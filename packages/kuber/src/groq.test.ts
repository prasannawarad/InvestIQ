import { afterEach, describe, expect, it, vi } from "vitest";
import { chat, collectReply, explainJargon, narrate, type ChatMessage } from "./index";
import { GroqError, streamGroqChat } from "./groq";
import { DEFAULT_GROQ_MODEL } from "./model";
import { recommendation } from "./test-data";

const SECRET = "org_secret gsk_abc123";
const chunk = (content: string, finish_reason: string | null = null) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason }] })}\n\n`;
const stream = (...parts: string[]) => new Response(parts.join(""), { status: 200 });
const mockFetch = (impl: () => Response | Promise<Response>) => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => impl());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
const sentBody = (fetchMock: ReturnType<typeof mockFetch>) => JSON.parse(fetchMock.mock.calls[0][1].body as string);
const ask: ChatMessage[] = [{ role: "user", content: "Am I at risk?" }];
const groq = { apiKey: "gsk_test" };
const drain = async (source: AsyncIterable<string>) => {
  let out = "";
  for await (const part of source) out += part;
  return out;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Groq request", () => {
  it("uses the shared default model with reasoning settings", async () => {
    const fetchMock = mockFetch(() => stream(chunk("Hi."), chunk("", "stop"), "data: [DONE]\n\n"));
    expect(await drain(streamGroqChat("sys", ask, { ...groq, maxTokens: 900 }))).toBe("Hi.");
    expect(DEFAULT_GROQ_MODEL).toBe("openai/gpt-oss-120b");
    expect(sentBody(fetchMock)).toMatchObject({
      model: DEFAULT_GROQ_MODEL,
      max_completion_tokens: 1600,
      reasoning_effort: "low",
    });
    expect(sentBody(fetchMock)).not.toHaveProperty("max_tokens");
  });

  it("sends no reasoning settings to other models", async () => {
    const fetchMock = mockFetch(() => stream(chunk("Hi.", "stop")));
    await drain(streamGroqChat("sys", ask, { ...groq, model: "qwen/qwen3-32b", maxTokens: 900 }));
    expect(sentBody(fetchMock)).toMatchObject({ model: "qwen/qwen3-32b", max_completion_tokens: 900 });
    expect(sentBody(fetchMock)).not.toHaveProperty("reasoning_effort");
  });

  it("keeps the request small enough for the per-minute token limit", async () => {
    const fetchMock = mockFetch(() => stream(chunk("Hi.", "stop")));
    const long = Array.from({ length: 12 }, (_, i): ChatMessage => ({ role: i % 2 ? "assistant" : "user", content: `${i} `.padEnd(4000, "x") }));
    await collectReply(chat(long, undefined, { groq }));
    const { messages } = sentBody(fetchMock) as { messages: ChatMessage[] };
    expect(messages.at(-1)?.content.startsWith("11 ")).toBe(true);
    expect(messages.reduce((n, m) => n + m.content.length, 0)).toBeLessThan(16_000);
  });
});

describe("fallback on Groq failure", () => {
  const cases: Array<[string, () => Response | Promise<Response>, string]> = [
    ["404", () => new Response(SECRET, { status: 404 }), "unavailable"],
    ["429", () => new Response(SECRET, { status: 429 }), "rate_limited"],
    ["empty content", () => stream(chunk("", "length"), "data: [DONE]\n\n"), "empty"],
    ["network error", () => Promise.reject(new Error(SECRET)), "unavailable"],
    ["error event mid-stream", () => stream(chunk("Half a"), `data: {"error":{"message":"${SECRET}"}}\n\n`), "unavailable"],
    ["stream cut short", () => stream(chunk("Half a")), "unavailable"],
    ["garbage", () => stream("data: <html>\n\n"), "unavailable"],
  ];

  it.each(cases)("%s gives the prepared reply and leaks nothing", async (_name, impl, reason) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockFetch(impl);
    const reply = await collectReply(chat(ask, undefined, { groq }));
    expect(reply).toMatchObject({ fallback: true, reason });
    expect(reply.message).toMatch(/^Every investment carries some risk/);
    expect(JSON.stringify([reply, warn.mock.calls])).not.toMatch(/gsk_|org_secret/);
  });

  it("falls back without a request when there is no key or the visitor is over the limit", async () => {
    const fetchMock = mockFetch(() => stream());
    expect(await collectReply(chat(ask, undefined, { groq: {} }))).toMatchObject({ reason: "no_key" });
    expect(await collectReply(chat(ask, undefined, { groq, skipModel: "rate_limited" }))).toMatchObject({ reason: "rate_limited" });
    expect(await collectReply(explainJargon("zeta spread", undefined, { groq: {} }))).toMatchObject({
      fallback: true,
      message: expect.stringContaining("Help page"),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("times out", async () => {
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    await expect(drain(streamGroqChat("s", ask, { ...groq, timeoutMs: 5 }))).rejects.toMatchObject(new GroqError("timeout"));
  });

  it("stays silent when the visitor has gone away", async () => {
    const gone = AbortSignal.abort();
    mockFetch(() => Promise.reject(new Error("aborted")));
    expect((await collectReply(chat(ask, undefined, { groq, abortSignal: gone }))).message).toBe("");
  });
});

describe("narrate", () => {
  it("passes narration whose figures come from the engine", async () => {
    mockFetch(() => stream(chunk("Sell $30"), chunk("0 of Apple. Stocks go from 65% to 59%"), chunk(".", "stop")));
    expect(await collectReply(narrate(recommendation, undefined, { groq }))).toEqual({
      message: "Sell $300 of Apple. Stocks go from 65% to 59%.",
      fallback: false,
    });
  });

  it("swaps to the engine text when the model invents a figure, without ever showing it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockFetch(() => stream(chunk("Sell $300 of Apple. You will make $9,999 "), chunk("next year. ", "stop")));
    const events = [];
    for await (const event of narrate(recommendation, undefined, { groq })) events.push(event);
    expect(events[0]).toEqual({ type: "text", text: "Sell $300 of Apple. " });
    expect(events[1]).toEqual({ type: "fallback", reason: "unverified_numbers" });
    expect(JSON.stringify(events)).not.toContain("9,999");
    expect(events[2]).toMatchObject({ text: expect.stringContaining("The suggestion is to sell $300 of Apple Inc.") });
  });
});
