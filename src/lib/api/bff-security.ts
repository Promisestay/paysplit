import { NextRequest } from "next/server";

const FIXED_API_BASE_URL = (
  process.env.PAYSPLIT_API_BASE_URL ??
  "https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1"
).replace(/\/+$/, "");

const ALLOWED_PREFIXES = [
  "health",
  "auth/",
  "kyc/",
  "salary-account",
  "notifications",
  "users/",
  "setup/",
  "categories",
  "wallets",
  "banks",
  "beneficiaries",
  "split-rules",
  "split-runs",
  "transactions",
  "dashboard/",
  "admin/",
];

export const CUSTOMER_COOKIE_NAME = "ps_token";
export const ADMIN_COOKIE_NAME = "ps_admin_token";

export function isCookieSecure(): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

export function getApiBaseUrl(): string {
  return FIXED_API_BASE_URL;
}

export function sanitizeProxyPath(segments: string[]): string | null {
  if (!segments.length) return null;
  const decodedSegments: string[] = [];

  for (const raw of segments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (
      !decoded ||
      decoded.includes("..") ||
      decoded.includes("\\") ||
      decoded.includes("/") ||
      decoded.includes("\0") ||
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded)
    ) {
      return null;
    }
    decodedSegments.push(encodeURIComponent(decoded));
  }

  const joined = decodedSegments.join("/");
  const isAllowed = ALLOWED_PREFIXES.some(
    (prefix) => joined === prefix.replace(/\/$/, "") || joined.startsWith(prefix),
  );
  if (!isAllowed) {
    return null;
  }

  return joined;
}

export function verifySameOriginMutation(request: NextRequest): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const hostHeader = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const expectedOrigins = new Set<string>();
  if (hostHeader) {
    const proto = request.headers.get("x-forwarded-proto") ?? (request.nextUrl.protocol.replace(":", "") || "http");
    expectedOrigins.add(`${proto}://${hostHeader}`);
    expectedOrigins.add(`https://${hostHeader}`);
    expectedOrigins.add(`http://${hostHeader}`);
  }
  if (process.env.NEXT_PUBLIC_APP_URL) {
    try {
      expectedOrigins.add(new URL(process.env.NEXT_PUBLIC_APP_URL).origin);
    } catch {
    }
  }

  const origin = request.headers.get("origin");
  if (origin) {
    return expectedOrigins.has(origin);
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return expectedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  return false;
}

export function deriveCookieMaxAgeFromJwt(token: string, fallbackSeconds = 60 * 60 * 24): number {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) {
      return fallbackSeconds;
    }
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const remaining = Math.floor(payload.exp - nowSeconds);
      return Math.max(0, remaining);
    }
    return fallbackSeconds;
  } catch {
    return fallbackSeconds;
  }
}
