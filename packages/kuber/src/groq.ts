import { completionOptions, resolveGroqModel } from "./model";
import { sseData } from "./sse";

export type GroqRuntimeConfig = {
  /** Missing key is allowed: callers then get the prepared reply. */
  apiKey?: string;
  model?: string;
  temperature?: number;
  /** Tokens for the visible reply. Room for hidden reasoning is added per model. */
  maxTokens?: number;
  timeoutMs?: number;
};

export type GroqMessage = { role: "user" | "assistant" | "system"; content: string };

export type GroqFailure = "no_key" | "rate_limited" | "timeout" | "unavailable" | "empty";

/** Carries a reason code only. Provider text can contain account details, so it never leaves `streamGroqChat`. */
export class GroqError extends Error {
  constructor(
    readonly reason: GroqFailure,
    detail = "",
  ) {
    super(`Groq request failed: ${reason}${detail ? ` (${detail})` : ""}`);
  }
}

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

type StreamChunk = {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
  error?: unknown;
};

export async function* streamGroqChat(
  systemContent: string,
  turns: GroqMessage[],
  cfg: GroqRuntimeConfig,
  abortSignal?: AbortSignal,
): AsyncGenerator<string> {
  const apiKey = cfg.apiKey?.trim();
  if (!apiKey) throw new GroqError("no_key");

  const model = resolveGroqModel(cfg.model);
  const timeout = AbortSignal.timeout(cfg.timeoutMs ?? 20_000);
  const signal = abortSignal ? AbortSignal.any([abortSignal, timeout]) : timeout;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: systemContent }, ...turns],
        temperature: cfg.temperature ?? 0.45,
        ...completionOptions(model, cfg.maxTokens ?? 900),
        stream: true,
      }),
    });
    if (res.status === 429) throw new GroqError("rate_limited");
    if (!res.ok || !res.body) throw new GroqError("unavailable", `HTTP ${res.status}`);

    let hasText = false;
    let finished = false;
    for await (const payload of sseData(res.body)) {
      if (payload === "[DONE]") break;
      const chunk = JSON.parse(payload) as StreamChunk;
      if (chunk.error) throw new GroqError("unavailable", "error during stream");
      const choice = chunk.choices?.[0];
      const piece = choice?.delta?.content;
      if (piece) {
        hasText ||= piece.trim() !== "";
        yield piece;
      }
      finished ||= Boolean(choice?.finish_reason);
    }
    if (!hasText) throw new GroqError("empty");
    if (!finished) throw new GroqError("unavailable", "stream ended early");
  } catch (error) {
    if (error instanceof GroqError) throw error;
    throw new GroqError(timeout.aborted ? "timeout" : "unavailable");
  }
}
