import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const isAdminSubdomain = host.startsWith("admin.");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-mfc-surface", isAdminSubdomain ? "admin" : "storefront");
  requestHeaders.set("x-mfc-pathname", request.nextUrl.pathname);

  if (isAdminSubdomain && request.nextUrl.pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/manager";
    return NextResponse.rewrite(url, {
      request: { headers: requestHeaders },
    });
  }

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
