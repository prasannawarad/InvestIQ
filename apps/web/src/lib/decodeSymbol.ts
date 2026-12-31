/** Reads a symbol from the address bar. A broken escape such as "%E0%A4%A" must not crash the page. */
export function decodeSymbol(raw: string | string[] | undefined): string {
  const text = String(raw ?? "");
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
