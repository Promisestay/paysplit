import { NextRequest, NextResponse } from "next/server";
import {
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

  const setupToken = typeof payload.setupToken === "string" ? payload.setupToken : "";
  if (!setupToken) {
    return NextResponse.json({ statusCode: 401, message: "Missing setup token" }, { status: 401 });
  }

  try {
    const upstream = await fetch(`${getApiBaseUrl()}/auth/password/set`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${setupToken}`,
      },
      body: JSON.stringify({
        password: payload.password,
        confirmPassword: payload.confirmPassword,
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

    const maxAge = deriveCookieMaxAgeFromJwt(token);
    const response = NextResponse.json({ ...safeBody, authenticated: true }, { status: 200 });
    response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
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
