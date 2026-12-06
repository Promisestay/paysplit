import createClient from "openapi-fetch";
import type { paths, components } from "@/lib/api/openapi.generated";
import { ApiError } from "@/lib/api/error-normalizer";

export type ApiPaths = paths;

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

export type FixedCreateWalletDto = Omit<components["schemas"]["CreateWalletDto"], "targetAmount"> & {
  targetAmount?: number | null;
};

export type FixedUpdateWalletDto = Omit<components["schemas"]["UpdateWalletDto"], "targetAmount"> & {
  targetAmount?: number | null;
};

export type FixedUpdateBeneficiaryDto = Omit<
  components["schemas"]["UpdateBeneficiaryDto"],
  "narration"
> & {
  narration?: string | null;
};

let unauthorizedInFlight: Promise<boolean> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler;
}

async function handleSingleFlightUnauthorized(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!unauthorizedInFlight) {
    unauthorizedInFlight = (async () => {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (res.ok) {
          return true;
        }
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        onUnauthorizedCallback?.();
        return false;
      } finally {
        unauthorizedInFlight = null;
      }
    })();
  }
  return unauthorizedInFlight;
}

export const rawClient = createClient<paths>({
  baseUrl: "/api/proxy",
  fetch: async (input) => fetch(input),
});

function toProxyUrl(apiPath: string): string {
  const normalized = apiPath.replace(/^\/api\/v1/, "").replace(/^\/+/, "");
  return `/api/proxy/${normalized}`;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, signal: callerSignal, ...rest } = init;
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  const timer =
    typeof globalThis !== "undefined" && timeoutMs > 0
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  try {
    return await fetch(url, { ...rest, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new ApiError({
        statusCode: 408,
        code: "REQUEST_TIMEOUT",
        message: "This request timed out after 30 seconds. Please check your connection and try again.",
      });
    }
    throw err;
  } finally {
    if (timer !== undefined) {
      globalThis.clearTimeout(timer);
    }
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function apiRequest<T = unknown>(
  apiPath: string,
  init: RequestInit & {
    idempotencyKey?: string;
    skipUnauthorizedRedirect?: boolean;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const {
    idempotencyKey,
    skipUnauthorizedRedirect,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    headers: initHeaders,
    ...rest
  } = init;
  const headers = new Headers(initHeaders);

  if (!(rest.body instanceof FormData) && rest.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (idempotencyKey) {
    headers.set("idempotency-key", idempotencyKey);
  }

  const execute = () =>
    fetchWithTimeout(toProxyUrl(apiPath), {
      ...rest,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      timeoutMs,
    });

  let response = await execute();

  if (response.status === 401 && !skipUnauthorizedRedirect) {
    const recovered = await handleSingleFlightUnauthorized();
    if (recovered) {
      response = await execute();
    }
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => ({})) : await response.text();

  if (!response.ok) {
    const errObj = (typeof payload === "object" && payload !== null ? payload : {}) as Record<
      string,
      unknown
    >;
    throw new ApiError({
      statusCode: response.status,
      code: typeof errObj.code === "string" ? errObj.code : undefined,
      message:
        typeof errObj.message === "string" || Array.isArray(errObj.message)
          ? (errObj.message as string | string[])
          : response.statusText || "Request failed",
      details: payload,
    });
  }

  return payload as T;
}

export async function apiBlobRequest(
  apiPath: string,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<{ blob: Blob; filename?: string }> {
  const response = await fetchWithTimeout(toProxyUrl(apiPath), {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    timeoutMs,
  });

  if (response.status === 401) {
    await handleSingleFlightUnauthorized();
    throw new ApiError({ statusCode: 401, message: "Session expired" });
  }
  if (!response.ok) {
    throw new ApiError({ statusCode: response.status, message: "Failed to export file" });
  }

  const disposition = response.headers.get("content-disposition") ?? "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const blob = await response.blob();
  return { blob, filename: match?.[1] };
}
