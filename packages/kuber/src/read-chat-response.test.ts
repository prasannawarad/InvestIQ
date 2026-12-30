import { describe, expect, it } from "vitest";
import { readKuberChatResponse, streamKuberReply } from "./read-chat-response";

/** Splits the bytes at every position to imitate awkward network chunks. */
function sse(text: string, size = 3): Response {
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8" } });
}

describe("streamKuberReply", () => {
  it("reports text as it grows, including split characters", async () => {
    const seen: string[] = [];
    const reply = await streamKuberReply(sse('data: {"t":"Caf"}\n\ndata: {"t":"é ☕"}\n\ndata: [DONE]\n\n', 1), (r) => seen.push(r.text));
    expect(reply).toEqual({ text: "Café ☕", fallback: false });
    expect(seen.slice(0, 2)).toEqual(["Caf", "Café ☕"]);
  });

  it("clears earlier text when a fallback starts", async () => {
    const reply = await streamKuberReply(sse('data: {"t":"Wrong"}\n\ndata: {"fallback":"timeout"}\n\ndata: {"t":"Prepared."}\n\ndata: [DONE]\n\n'));
    expect(reply).toEqual({ text: "Prepared.", fallback: true });
  });

  it("rejects a stream that stops early", async () => {
    await expect(streamKuberReply(sse('data: {"t":"Half"}\n\n'))).rejects.toThrow(/try again/);
  });

  it("reads JSON replies", async () => {
    expect(await streamKuberReply(Response.json({ message: "Hi", fallback: true }))).toEqual({ text: "Hi", fallback: true });
    expect(await streamKuberReply(Response.json({ message: "Too long." }, { status: 400 }))).toEqual({ text: "Too long.", fallback: true });
  });
});

describe("readKuberChatResponse", () => {
  it("never shows raw server output", async () => {
    expect(await readKuberChatResponse(new Response("<html>gsk_secret</html>", { status: 500 }))).toMatch(/could not answer/);
    expect(await readKuberChatResponse(new Response("", { status: 500 }))).toMatch(/could not answer/);
    expect(await readKuberChatResponse(Response.json({ message: "Hello" }))).toBe("Hello");
  });
});
