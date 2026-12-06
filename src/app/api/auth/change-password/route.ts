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

  const token = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ statusCode: 401, message: "Not authenticated" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ statusCode: 400, message: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${getApiBaseUrl()}/auth/password/change`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    if (!upstream.ok) {
      return NextResponse.json(data, { status: upstream.status });
    }

    const nextToken =
      typeof data.accessToken === "string"
        ? data.accessToken
        : typeof data.token === "string"
          ? data.token
          : null;

    const { accessToken: _a, token: _t, ...safeBody } = data;
    void _a;
    void _t;

    const response = NextResponse.json({ ...safeBody, updated: true }, { status: 200 });
    if (nextToken) {
      response.cookies.set(CUSTOMER_COOKIE_NAME, nextToken, {
        httpOnly: true,
        secure: isCookieSecure(),
        sameSite: "lax",
        path: "/",
        maxAge: deriveCookieMaxAgeFromJwt(nextToken),
      });
    }
    return response;
  } catch {
    return NextResponse.json(
      { statusCode: 503, message: "Password service temporarily unavailable" },
      { status: 503 },
    );
  }
}
