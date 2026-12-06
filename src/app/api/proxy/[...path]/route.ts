import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  CUSTOMER_COOKIE_NAME,
  getApiBaseUrl,
  sanitizeProxyPath,
  verifySameOriginMutation,
} from "@/lib/api/bff-security";

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  if (!verifySameOriginMutation(request)) {
    return NextResponse.json(
      { statusCode: 403, message: "Invalid request origin" },
      { status: 403 },
    );
  }

  const { path } = await context.params;
  const safePath = sanitizeProxyPath(path);
  if (!safePath) {
    return NextResponse.json(
      { statusCode: 400, message: "Invalid API path" },
      { status: 400 },
    );
  }

  const isAdminPath = safePath === "admin" || safePath.startsWith("admin/");
  const token = request.cookies.get(isAdminPath ? ADMIN_COOKIE_NAME : CUSTOMER_COOKIE_NAME)?.value;

  const targetUrl = new URL(`${getApiBaseUrl()}/${safePath}`);
  request.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("content-type", contentType);
  }
  const accept = request.headers.get("accept");
  if (accept) {
    headers.set("accept", accept);
  }
  const idempotencyKey = request.headers.get("idempotency-key");
  if (idempotencyKey && /^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
    headers.set("idempotency-key", idempotencyKey);
  }
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) {
      responseHeaders.set("content-type", upstreamType);
    }
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) {
      responseHeaders.set("content-disposition", disposition);
    }
    responseHeaders.set("cache-control", "no-store");

    const responseBody = await upstream.arrayBuffer();
    return new NextResponse(responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { statusCode: 503, message: "Upstream service temporarily unavailable" },
      { status: 503 },
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
