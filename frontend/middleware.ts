import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("aura_access_token")?.value;

  const isProtected =
    pathname.startsWith("/account") ||
    pathname.startsWith("/store-admin") ||
    pathname.startsWith("/super-admin") ||
    pathname.startsWith("/shop/cart") ||
    pathname.startsWith("/checkout");

  if (isProtected && !token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/login" && token) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};