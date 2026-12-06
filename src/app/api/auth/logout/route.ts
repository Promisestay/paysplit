import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  CUSTOMER_COOKIE_NAME,
  getApiBaseUrl,
  isCookieSecure,
  verifySameOriginMutation,
} from "@/lib/api/bff-security";

export async function POST(request: NextRequest) {
  if (!verifySameOriginMutation(request)) {
    return NextResponse.json({ statusCode: 403, message: "Invalid request origin" }, { status: 403 });
  }

  let portal = "customer";
  try {
    const body = (await request.json().catch(() => ({}))) as { portal?: string };
    if (body.portal === "admin") portal = "admin";
  } catch {
  }

  const cookieName = portal === "admin" ? ADMIN_COOKIE_NAME : CUSTOMER_COOKIE_NAME;
  const token = request.cookies.get(cookieName)?.value;

  try {
    if (token) {
      await fetch(`${getApiBaseUrl()}/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      }).catch(() => undefined);
    }
  } finally {
    const response = NextResponse.json({ signedOut: true }, { status: 200 });
    response.cookies.set(cookieName, "", {
      httpOnly: true,
      secure: isCookieSecure(),
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  }
}
