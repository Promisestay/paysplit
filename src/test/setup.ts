import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn> | null = null;
const capturedReactChildErrors: string[] = [];
let allowExpectedError = false;

export function setAllowExpectedError(allowed: boolean) {
  allowExpectedError = allowed;
}

beforeEach(() => {
  allowExpectedError = false;
  capturedReactChildErrors.length = 0;
  const originalError = console.error.bind(console);
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    const joined = args.map((arg) => (typeof arg === "string" ? arg : String(arg))).join(" ");
    if (
      !allowExpectedError &&
      (joined.includes("Objects are not valid as a React child") ||
        joined.includes("The above error occurred"))
    ) {
      capturedReactChildErrors.push(joined);
    }
    if (!allowExpectedError) {
      originalError(...args);
    }
  });
});

afterEach(() => {
  cleanup();
  if (consoleErrorSpy) {
    consoleErrorSpy.mockRestore();
    consoleErrorSpy = null;
  }
  if (capturedReactChildErrors.length > 0) {
    const msg = capturedReactChildErrors.join("\n");
    capturedReactChildErrors.length = 0;
    throw new Error(`Unexpected React child/runtime error:\n${msg}`);
  }
});

export function assertSafeRenderedOutput(container: HTMLElement) {
  const text = container.textContent ?? "";
  if (text.includes("[object Object]")) {
    throw new Error(`Rendered output contained [object Object]: ${text.slice(0, 300)}`);
  }
  if (capturedReactChildErrors.length > 0) {
    throw new Error(`React child error recorded: ${capturedReactChildErrors[0]}`);
  }
}
