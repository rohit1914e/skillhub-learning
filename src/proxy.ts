import { NextResponse, type NextRequest } from "next/server";

// Optimistic gate only: every page, action and route handler checks the session
// and ownership against the database. This just skips rendering for signed-out visitors.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("skillhub_session")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/learning", "/learn/:path*", "/teach/:path*", "/teach", "/settings"] };
