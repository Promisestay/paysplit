import { z } from "zod";
import { humanizeEnumLabel, type DestinationInput } from "@/lib/api/formatters";
import {
  PaginationSchema,
  SplitRunSchema,
  SplitRunSkippedItemSchema,
  SplitRunsListResponseSchema,
  SplitRuleSchema,
  TransactionSchema,
  parseLenient,
} from "@/lib/api/schemas/common";
import type { SemanticStatus } from "@/components/ui/status-badge";

export type SplitRunData = z.infer<typeof SplitRunSchema>;
export type SplitRunTransactionData = z.infer<typeof TransactionSchema>;
export type SplitRunSkippedItemData = z.infer<typeof SplitRunSkippedItemSchema>;
export type SplitRuleData = z.infer<typeof SplitRuleSchema>;

export interface SplitRunMetrics {
  baseAmountKobo: number | null;
  availableAmountKobo: number | null;
  toWalletsKobo: number | null;
  toBeneficiariesKobo: number | null;
  feesKobo: number | null;
  salaryUsedKobo: number | null;
  remainingKobo: number | null;
}

function finiteNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function unwrapSplitRun(raw: unknown): SplitRunData {
  const obj =
    typeof raw === "object" && raw !== null
      ? "run" in raw && (raw as Record<string, unknown>).run
        ? (raw as Record<string, unknown>).run
        : "data" in raw &&
            typeof (raw as Record<string, unknown>).data === "object" &&
            !Array.isArray((raw as Record<string, unknown>).data)
          ? (raw as Record<string, unknown>).data
          : raw
      : raw;
  return parseLenient(SplitRunSchema, obj, "splitRuns.detail");
}

export function unwrapSplitRunsList(raw: unknown): {
  items: SplitRunData[];
  meta: z.infer<typeof PaginationSchema> | undefined;
} {
  const parsed = parseLenient(SplitRunsListResponseSchema, raw, "splitRuns.list");
  const candidate = Array.isArray(raw)
    ? raw
    : (parsed.data ?? parsed.items ?? parsed.runs ?? []);
  return {
    items: parseLenient(z.array(SplitRunSchema), candidate, "splitRuns.list.items"),
    meta: parsed.pagination ?? parsed.meta,
  };
}

export function mapSplitRunStatus(
  raw: string | null | undefined,
): { status: SemanticStatus; label: string } {
  const key = typeof raw === "string" ? raw.toLowerCase().trim().replace(/[\s-]+/g, "_") : "";
  if (key === "completed" || key === "success" || key === "succeeded") {
    return { status: "success", label: "Successful" };
  }
  if (key === "partial" || key === "partially_completed") {
    return { status: "partially_completed", label: "Partially Completed" };
  }
  if (key === "failed") {
    return { status: "failed", label: "Failed" };
  }
  if (key === "pending" || key === "processing") {
    return { status: "pending", label: "Pending" };
  }
  return { status: "unknown", label: humanizeEnumLabel(raw, "Unknown") };
}

export function deriveSplitRunMetrics(run: SplitRunData): SplitRunMetrics {
  const baseAmountKobo = finiteNumberOrNull(run.baseAmount);
  const availableAmountKobo = finiteNumberOrNull(run.availableAmount);
  const toWalletsKobo = finiteNumberOrNull(run.toWallets);
  const toBeneficiariesKobo = finiteNumberOrNull(run.toBeneficiaries);
  const feesKobo = finiteNumberOrNull(run.fees);

  const salaryUsedKobo =
    toWalletsKobo !== null && toBeneficiariesKobo !== null
      ? toWalletsKobo + toBeneficiariesKobo
      : null;

  const remainingKobo =
    availableAmountKobo !== null &&
    toWalletsKobo !== null &&
    toBeneficiariesKobo !== null &&
    feesKobo !== null
      ? availableAmountKobo - toWalletsKobo - toBeneficiariesKobo - feesKobo
      : null;

  return {
    baseAmountKobo,
    availableAmountKobo,
    toWalletsKobo,
    toBeneficiariesKobo,
    feesKobo,
    salaryUsedKobo,
    remainingKobo,
  };
}

export function orderSplitRunTransactions(
  transactions: SplitRunTransactionData[] | null | undefined,
): SplitRunTransactionData[] {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];
  return [...transactions].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb);
  });
}

export function findSplitRuleForDestination(
  destination: DestinationInput,
  rules: SplitRuleData[],
): SplitRuleData | null {
  if (!destination || typeof destination !== "object") return null;
  const destId = typeof destination.id === "string" ? destination.id.trim() : "";
  if (!destId) return null;
  const destType = typeof destination.type === "string" ? destination.type.toLowerCase() : "";

  return (
    rules.find((rule) => {
      if (destType === "wallet" && rule.destinationType === "wallet") {
        return rule.walletId === destId || rule.destinationId === destId;
      }
      if (destType === "beneficiary" && rule.destinationType === "beneficiary") {
        return rule.beneficiaryId === destId || rule.destinationId === destId;
      }
      return rule.walletId === destId || rule.beneficiaryId === destId || rule.destinationId === destId;
    }) ?? null
  );
}
