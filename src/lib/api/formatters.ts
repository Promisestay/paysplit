import { z } from "zod";

export const DestinationObjectSchema = z
  .object({
    type: z.string().nullable().optional(),
    id: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
    accountName: z.string().nullable().optional(),
    bankName: z.string().nullable().optional(),
  })
  .passthrough();

export type DestinationObject = z.infer<typeof DestinationObjectSchema>;
export type DestinationInput = string | DestinationObject | null | undefined;

export interface CategoryLike {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
}

const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  salary_credit: "Salary Credit",
  salary: "Salary Credit",
  wallet_allocation: "Wallet Allocation",
  wallet_transfer: "Wallet Transfer",
  wallet_to_salary: "Wallet to Salary",
  beneficiary_payout: "Beneficiary Payout",
  beneficiary_transfer: "Beneficiary Transfer",
  split_run: "Split Execution",
};

const TRANSACTION_DIRECTION_LABELS: Record<string, string> = {
  in: "Money In",
  out: "Money Out",
  all: "All",
};

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function humanizeEnumLabel(raw: string | null | undefined, fallback = "Other"): string {
  const cleaned = nonEmptyString(raw);
  if (!cleaned) return fallback;
  const spaced = cleaned.replace(/[_-]+/g, " ").trim();
  if (!spaced) return fallback;
  return spaced.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatDestination(
  destination: DestinationInput,
  fallbackName?: string | null,
  fallbackDescription?: string | null,
): string {
  const direct = nonEmptyString(destination);
  if (direct) return direct;

  if (destination && typeof destination === "object") {
    const objName =
      nonEmptyString(destination.name) ??
      nonEmptyString(destination.accountName) ??
      nonEmptyString(destination.bankName);
    if (objName) return objName;
    if (destination.type === "salary_account") return "Salary Account";
  }

  return nonEmptyString(fallbackName) ?? nonEmptyString(fallbackDescription) ?? "—";
}

export function getDestinationHref(destination: DestinationInput): string | null {
  if (!destination || typeof destination !== "object") {
    return null;
  }
  const id = nonEmptyString(destination.id);
  if (!id) return null;
  if (destination.type === "wallet") {
    return `/destinations/wallets/${id}`;
  }
  if (destination.type === "beneficiary") {
    return `/destinations/beneficiaries/${id}`;
  }
  return null;
}

export function formatSource(
  source: DestinationInput,
  fallback?: string | null,
): string {
  const direct = nonEmptyString(source);
  if (direct) return direct;

  if (source && typeof source === "object") {
    const objName =
      nonEmptyString(source.name) ??
      nonEmptyString(source.accountName) ??
      nonEmptyString(source.bankName);
    if (objName) return objName;
    if (source.type === "salary_account") return "Salary Account";
  }

  return nonEmptyString(fallback) ?? "PaySplit Salary Account";
}

export function formatCategory(
  category: string | CategoryLike | null | undefined,
  categoryName?: string | null,
  fallback = "General",
): string {
  const direct = nonEmptyString(category);
  if (direct) return direct;
  if (category && typeof category === "object") {
    const objName = nonEmptyString(category.name);
    if (objName) return objName;
  }
  return nonEmptyString(categoryName) ?? fallback;
}

export function formatTransactionType(rawType: string | null | undefined): string {
  const normalized = nonEmptyString(rawType)?.toLowerCase().replace(/[\s-]+/g, "_");
  if (!normalized) return "Other";
  return TRANSACTION_TYPE_LABELS[normalized] ?? humanizeEnumLabel(normalized, "Other");
}

export function formatTransactionDirection(rawDirection: string | null | undefined): string {
  const normalized = nonEmptyString(rawDirection)?.toLowerCase().replace(/[\s-]+/g, "_");
  if (!normalized) return "Other";
  return TRANSACTION_DIRECTION_LABELS[normalized] ?? humanizeEnumLabel(normalized, "Other");
}

export function formatNotificationText(
  body: string | null | undefined,
  message: string | null | undefined,
  title?: string | null,
): string {
  return (
    nonEmptyString(body) ??
    nonEmptyString(message) ??
    nonEmptyString(title) ??
    "Account update"
  );
}

export function formatSplitRunTrigger(trigger: string | null | undefined): string {
  const normalized = nonEmptyString(trigger)?.toLowerCase().replace(/[\s-]+/g, "_");
  if (!normalized) return "Automatic run";
  if (normalized === "manual") return "Manual run";
  if (
    normalized === "automatic" ||
    normalized === "auto" ||
    normalized === "salary_credit" ||
    normalized === "scheduled"
  ) {
    return "Automatic run";
  }
  return humanizeEnumLabel(normalized, "Split run");
}

export function formatDestinationTypeBadge(destination: DestinationInput): string | null {
  const rawType =
    destination && typeof destination === "object" ? destination.type : null;
  const normalized = nonEmptyString(rawType)?.toLowerCase().replace(/[\s-]+/g, "_");
  if (!normalized) return null;
  if (normalized === "wallet") return "Wallet";
  if (normalized === "beneficiary") return "Beneficiary";
  if (normalized === "salary_account") return "Salary Account";
  return humanizeEnumLabel(normalized, "Destination");
}
