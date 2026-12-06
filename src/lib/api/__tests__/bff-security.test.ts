import { describe, expect, it } from "vitest";
import { deriveCookieMaxAgeFromJwt, sanitizeProxyPath } from "@/lib/api/bff-security";
import { ApiError, normalizeError } from "@/lib/api/error-normalizer";

function createFakeJwt(expOffsetSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ sub: "user_1", exp: Math.floor(Date.now() / 1000) + expOffsetSeconds }),
  ).toString("base64url");
  return `${header}.${payload}.sig`;
}

describe("BFF security helpers", () => {
  it("allows valid API route segments and blocks path traversal or arbitrary hosts", () => {
    expect(sanitizeProxyPath(["wallets", "123", "move"])).toBe("wallets/123/move");
    expect(sanitizeProxyPath(["dashboard", "summary"])).toBe("dashboard/summary");
    expect(sanitizeProxyPath(["..", "etc", "passwd"])).toBeNull();
    expect(sanitizeProxyPath(["wallets", "%2e%2e", "secret"])).toBeNull();
    expect(sanitizeProxyPath(["https://evil.com", "steal"])).toBeNull();
    expect(sanitizeProxyPath(["unknown-prefix", "foo"])).toBeNull();
  });

  it("derives cookie maxAge from JWT exp claim", () => {
    const token = createFakeJwt(3600);
    const maxAge = deriveCookieMaxAgeFromJwt(token);
    expect(maxAge).toBeGreaterThan(3590);
    expect(maxAge).toBeLessThanOrEqual(3600);

    const expiredToken = createFakeJwt(-100);
    expect(deriveCookieMaxAgeFromJwt(expiredToken)).toBe(0);
    expect(deriveCookieMaxAgeFromJwt("not-a-jwt", 1200)).toBe(1200);
  });
});

describe("error normalizer", () => {
  it("distinguishes network, 4xx field validation, provider 503, and 5xx errors", () => {
    const net = normalizeError(new TypeError("Failed to fetch"));
    expect(net.kind).toBe("network");

    const val = normalizeError(
      new ApiError({
        statusCode: 400,
        message: ["email must be an email", "password should not be empty"],
      }),
    );
    expect(val.kind).toBe("client");
    expect(val.fieldErrors?.email).toBe("email must be an email");
    expect(val.fieldErrors?.password).toBe("password should not be empty");

    const provider = normalizeError(
      new ApiError({ statusCode: 503, code: "PROVIDER_UNAVAILABLE", message: "Down" }),
    );
    expect(provider.kind).toBe("provider");

    const server = normalizeError(new ApiError({ statusCode: 500, message: "Crash" }));
    expect(server.kind).toBe("server");
  });
});
