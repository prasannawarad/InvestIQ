/** Shared client for `/api/kuber/*` replies. Handles both formats: SSE and `{ message, fallback }` JSON. */
import { sseData } from "./sse";

const UNREADABLE = "Kuber could not answer just now. Please try again in a moment.";

/**
 * SSE events: `{"t": "..."}` is more text. `{"fallback": "<reason>"}` means "clear anything shown so far,
 * a prepared reply follows". `{"portfolio": "..."}` comes first and says whose data the reply used.
 * `[DONE]` ends a complete reply.
 */
export type KuberWireEvent = { t: string } | { fallback: string } | { portfolio: PortfolioSource };
export type PortfolioSource = "own" | "example" | "none";

export type KuberReply = {
  text: string;
  /** True when the text was prepared in advance or written by code, not by the live model. */
  fallback: boolean;
  portfolio?: PortfolioSource;
};

/** Reads a reply, calling `onUpdate` with the full text so far each time it grows. Throws if there is no usable reply. */
export async function streamKuberReply(
  response: Response,
  onUpdate?: (reply: KuberReply) => void,
): Promise<KuberReply> {
  const reply: KuberReply = { text: "", fallback: false };

  if (response.ok && response.body && response.headers.get("content-type")?.includes("text/event-stream")) {
    let complete = false;
    for await (const payload of sseData(response.body)) {
      if (payload === "[DONE]") {
        complete = true;
        break;
      }
      const event = JSON.parse(payload) as Partial<{ t: string; fallback: string; portfolio: PortfolioSource }>;
      if (event.portfolio) reply.portfolio = event.portfolio;
      if (typeof event.fallback === "string") {
        reply.text = "";
        reply.fallback = true;
      } else if (typeof event.t === "string") {
        reply.text += event.t;
        onUpdate?.({ ...reply });
      }
    }
    if (!complete) throw new Error(UNREADABLE);
  } else {
    const body = (await response.json().catch(() => null)) as { message?: unknown; fallback?: unknown; portfolio?: PortfolioSource } | null;
    reply.text = typeof body?.message === "string" ? body.message : "";
    reply.fallback = body?.fallback === true || !response.ok;
    reply.portfolio = body?.portfolio;
  }

  reply.text = reply.text.trim();
  if (!reply.text) throw new Error(UNREADABLE);
  onUpdate?.({ ...reply });
  return reply;
}
