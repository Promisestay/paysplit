import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  CUSTOMER_COOKIE_NAME,
  getApiBaseUrl,
  isCookieSecure,
} from "@/lib/api/bff-security";

export async function GET(request: NextRequest) {
  const portal = request.nextUrl.searchParams.get("portal") === "admin" ? "admin" : "customer";
  const cookieName = portal === "admin" ? ADMIN_COOKIE_NAME : CUSTOMER_COOKIE_NAME;
  const token = request.cookies.get(cookieName)?.value;

  if (!token) {
    return NextResponse.json({ authenticated: false, user: null, onboarding: null }, { status: 401 });
  }

  const upstreamPath = portal === "admin" ? "/admin/me" : "/auth/me";
  try {
    const upstream = await fetch(`${getApiBaseUrl()}${upstreamPath}`, {
      method: "GET",
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    if (!upstream.ok) {
      const response = NextResponse.json(
        { authenticated: false, user: null, onboarding: null },
        { status: upstream.status === 401 ? 401 : upstream.status },
      );
      if (upstream.status === 401) {
        response.cookies.set(cookieName, "", {
          httpOnly: true,
          secure: isCookieSecure(),
          sameSite: "lax",
          path: "/",
          maxAge: 0,
        });
      }
      return response;
    }

    const user = "user" in data ? data.user : data;
    const onboarding = "onboarding" in data ? data.onboarding : null;
    return NextResponse.json({ authenticated: true, user, onboarding }, { status: 200 });
  } catch {
    return NextResponse.json(
      { statusCode: 503, message: "Session verification service unavailable" },
      { status: 503 },
    );
  }
}
