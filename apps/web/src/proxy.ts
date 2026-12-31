import { NextResponse, type NextRequest } from "next/server";

/** Fixes two kinds of address that Next.js would answer with an error page. */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  try {
    decodeURIComponent(pathname);
  } catch {
    // A broken escape such as /current/%E0%A4%A
    return NextResponse.redirect(new URL(pathname.startsWith("/current") ? "/current" : "/", request.url));
  }
  // The page folder is `Kuber`, and paths are case-sensitive. People type `/kuber`.
  if (/^\/kuber(\/|$)/.test(pathname)) {
    return NextResponse.redirect(new URL(pathname.replace("/kuber", "/Kuber") + search, request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!api|_next).*)"] };
