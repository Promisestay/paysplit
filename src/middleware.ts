import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, CUSTOMER_COOKIE_NAME } from "@/lib/api/bff-security";

const CUSTOMER_PROTECTED = [
  "/dashboard",
  "/transactions",
  "/destinations",
  "/split-rules",
  "/split-runs",
  "/onboarding",
  "/settings",
  "/notifications",
];

const AUTH_PAGES = ["/login", "/signup", "/forgot-password"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const customerToken = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
  const adminToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;

  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login") {
      if (adminToken) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
      return NextResponse.next();
    }
    if (!adminToken) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    return NextResponse.next();
  }

  const isProtectedCustomer = CUSTOMER_PROTECTED.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isProtectedCustomer && !customerToken) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (AUTH_PAGES.includes(pathname) && customerToken) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/transactions/:path*",
    "/destinations/:path*",
    "/split-rules/:path*",
    "/split-runs/:path*",
    "/onboarding/:path*",
    "/settings/:path*",
    "/notifications/:path*",
    "/login",
    "/signup",
    "/forgot-password",
    "/admin/:path*",
  ],
};
