/**
 * Best-effort limit on paid API calls, per visitor and per minute.
 *
 * Counts live in this process, so each serverless instance has its own and a restart clears them.
 * That is enough to stop one visitor using up a free-tier key by accident. It will not stop a
 * determined attacker; that needs a shared store or a limit at the host's edge.
 */
const WINDOW_MS = 60_000;
const MAX_TRACKED = 5_000;

export type RateLimiter = (key: string, now?: number) => boolean;

/** Returns a function that says whether this key may make one more request. */
export function createRateLimiter(maxPerMinute: number): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return (key, now = Date.now()) => {
    const current = windows.get(key);
    if (current && now - current.start < WINDOW_MS) {
      current.count += 1;
      return current.count <= maxPerMinute;
    }
    if (windows.size >= MAX_TRACKED) {
      for (const [k, w] of windows) if (now - w.start >= WINDOW_MS) windows.delete(k);
      // Still full of live entries: drop the oldest so memory stays bounded.
      if (windows.size >= MAX_TRACKED) windows.delete(windows.keys().next().value!);
    }
    windows.delete(key);
    windows.set(key, { start: now, count: 1 });
    return true;
  };
}

/**
 * Who is calling. Netlify overwrites `x-nf-client-connection-ip`, so a visitor cannot fake it there.
 * Anywhere else any such header could be made up, so all callers share one count.
 */
export function clientKey(request: Request): string {
  const address = process.env.ON_NETLIFY ? request.headers.get("x-nf-client-connection-ip")?.trim() : undefined;
  return address || "everyone";
}

/** Shared by chat, narrate and jargon. Over the limit, those routes answer with the prepared reply. */
export const allowLlmCall = createRateLimiter(20);
export const allowSpeechCall = createRateLimiter(10);
