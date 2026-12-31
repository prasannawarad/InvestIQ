import { NextResponse, type NextRequest } from "next/server";

/** The page folder is `Kuber`, and paths are case-sensitive. People type `/kuber`. */
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (!url.pathname.startsWith("/kuber")) return NextResponse.next();
  url.pathname = url.pathname.replace(/^\/kuber/, "/Kuber");
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/kuber", "/kuber/:path*"] };
