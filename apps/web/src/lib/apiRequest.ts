import type { z } from "zod";
import { MAX_BODY_BYTES } from "./requestSchemas";

/**
 * Open CORS because the extension calls from any site. The private-network header lets an HTTPS page
 * reach a local dev server: https://developer.chrome.com/blog/private-network-access-preflight
 */
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Private-Network": "true",
};

export function corsPreflight(): Response {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export function errorResponse(message: string, status: number): Response {
  return Response.json({ message }, { status, headers: corsHeaders });
}

/** Reads at most `maxBytes`. Counts real bytes, because the Content-Length header can be missing or wrong. */
async function readText(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      void reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

type Parsed<T> = { ok: true; data: T } | { ok: false; response: Response };

/** Size limit, JSON parsing and schema check for every POST route. Error text is safe to show to users. */
export async function parseBody<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
  maxBytes = MAX_BODY_BYTES,
): Promise<Parsed<z.output<S>>> {
  const fail = (message: string, status: number) => ({ ok: false as const, response: errorResponse(message, status) });

  let json: unknown;
  try {
    const text = await readText(request, maxBytes);
    if (text === null) return fail("That request is too large.", 413);
    json = JSON.parse(text);
  } catch {
    return fail("Send valid JSON.", 400);
  }

  const result = schema.safeParse(json);
  if (result.success) return { ok: true, data: result.data as z.output<S> };
  const issue = result.error.issues[0];
  const message = issue?.code === "invalid_type" || !issue ? `Check this field: ${issue?.path.join(".") || "body"}.` : issue.message;
  return fail(message, 400);
}
