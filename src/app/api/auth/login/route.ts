import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  CUSTOMER_COOKIE_NAME,
  deriveCookieMaxAgeFromJwt,
  getApiBaseUrl,
  isCookieSecure,
  verifySameOriginMutation,
} from "@/lib/api/bff-security";

export async function POST(request: NextRequest) {
  if (!verifySameOriginMutation(request)) {
    return NextResponse.json({ statusCode: 403, message: "Invalid request origin" }, { status: 403 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ statusCode: 400, message: "Invalid JSON payload" }, { status: 400 });
  }

  const isAdmin = payload.portal === "admin";
  const upstreamPath = isAdmin ? "/admin/auth/login" : "/auth/login";
  const cookieName = isAdmin ? ADMIN_COOKIE_NAME : CUSTOMER_COOKIE_NAME;

  try {
    const upstream = await fetch(`${getApiBaseUrl()}${upstreamPath}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: payload.email,
        password: payload.password,
        rememberMe: Boolean(payload.rememberMe),
      }),
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    if (!upstream.ok) {
      return NextResponse.json(data, { status: upstream.status });
    }

    const token =
      typeof data.accessToken === "string"
        ? data.accessToken
        : typeof data.token === "string"
          ? data.token
          : null;

    if (!token) {
      return NextResponse.json(
        { statusCode: 502, message: "Authentication response missing access token" },
        { status: 502 },
      );
    }

    const { accessToken: _a, token: _t, ...safeBody } = data;
    void _a;
    void _t;

    const maxAge = deriveCookieMaxAgeFromJwt(token, payload.rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24);
    const response = NextResponse.json({ ...safeBody, authenticated: true }, { status: 200 });
    response.cookies.set(cookieName, token, {
      httpOnly: true,
      secure: isCookieSecure(),
      sameSite: "lax",
      path: "/",
      maxAge,
    });
    return response;
  } catch {
    return NextResponse.json(
      { statusCode: 503, message: "Authentication service unavailable" },
      { status: 503 },
    );
  }
}
