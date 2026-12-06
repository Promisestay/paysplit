const ngnZeroDecimalFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const ngnTwoDecimalFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function toKobo(input: string | number): number {
  const cleaned = String(input).replace(/[₦,\s_]/g, "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error("Invalid monetary amount");
  }
  const negative = cleaned.startsWith("-");
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [wholePart = "0", fracPart = ""] = unsigned.split(".");
  if (fracPart.length > 2) {
    throw new Error("Amount supports at most 2 decimal places");
  }
  const paddedFrac = fracPart.padEnd(2, "0");
  const kobo = Number(wholePart) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(kobo)) {
    throw new Error("Amount exceeds safe integer range");
  }
  return negative ? -kobo : kobo;
}

export function koboToNairaString(kobo: number): string {
  const safe = Math.trunc(kobo);
  const whole = Math.trunc(safe / 100);
  const frac = Math.abs(safe % 100);
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, "0")}`;
}

export function formatNgn(
  kobo: number,
  options?: { signed?: boolean; forceDecimals?: boolean },
): string {
  const safeKobo = Math.trunc(Number.isFinite(kobo) ? kobo : 0);
  const absNaira = Math.abs(safeKobo) / 100;
  const hasMinor = Math.abs(safeKobo) % 100 !== 0;
  const formatter =
    options?.forceDecimals || hasMinor ? ngnTwoDecimalFormatter : ngnZeroDecimalFormatter;
  const formatted = formatter.format(absNaira);

  if (options?.signed) {
    if (safeKobo > 0) return `+${formatted}`;
    if (safeKobo < 0) return `-${formatted}`;
    return formatted;
  }

  return safeKobo < 0 ? `-${formatted}` : formatted;
}

export function formatGroupedNairaInput(raw: string): string {
  const sanitized = raw.replace(/[₦,\s_]/g, "");
  if (!sanitized) return "";
  const hasLeadingMinus = sanitized.startsWith("-");
  const unsigned = hasLeadingMinus ? sanitized.slice(1) : sanitized;
  const digitsAndDots = unsigned.replace(/[^0-9.]/g, "");
  if (!digitsAndDots) return hasLeadingMinus ? "-" : "";

  const dotIdx = digitsAndDots.indexOf(".");
  let wholeRaw = dotIdx === -1 ? digitsAndDots : digitsAndDots.slice(0, dotIdx);
  const fracRaw =
    dotIdx === -1 ? "" : digitsAndDots.slice(dotIdx + 1).replace(/\./g, "").slice(0, 2);

  if (wholeRaw.length > 1) {
    wholeRaw = wholeRaw.replace(/^0+(?=\d)/, "");
  }

  const groupedWhole = wholeRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const prefix = hasLeadingMinus ? "-" : "";
  if (dotIdx !== -1) {
    return `${prefix}${groupedWhole || "0"}.${fracRaw}`;
  }
  return `${prefix}${groupedWhole}`;
}

export function parsePositiveTargetKobo(input: string): { kobo: number } | { error: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { error: "Enter a target amount or choose no target" };
  }
  try {
    const kobo = toKobo(trimmed);
    if (kobo <= 0) {
      return { error: "Target amount must be greater than zero" };
    }
    return { kobo };
  } catch {
    return { error: "Enter a valid positive amount" };
  }
}

export function toBasisPoints(percentage: number): number {
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new Error("Percentage must be between 0 and 100");
  }
  return Math.round(percentage * 100);
}

export function percentageOfSalaryKobo(originalSalaryKobo: number, percentage: number): number {
  const safeSalary = Math.trunc(originalSalaryKobo);
  if (safeSalary <= 0 || percentage <= 0) {
    return 0;
  }
  const bps = BigInt(toBasisPoints(percentage));
  const salaryBig = BigInt(safeSalary);
  const floored = (salaryBig * bps) / 10000n;
  return Number(floored);
}
