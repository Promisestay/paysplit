import { z } from "zod";
import { DashboardCashFlowResponseSchema } from "@/lib/api/schemas/common";

export interface CashFlowBucket {
  label: string;
  walletsKobo: number;
  beneficiariesKobo: number;
}

export const EMPTY_BASELINE_LABELS = [
  "Jun 25",
  "Jul 25",
  "Aug 25",
  "Sep 25",
  "Oct 25",
  "Nov 25",
  "Dec 25",
  "Jan 25",
  "Feb 25",
];

export function getDateRangeParams(range: string): { from?: string; to?: string } {
  const to = new Date();
  const toStr = to.toISOString().slice(0, 10);
  if (range === "30d") {
    const from = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    return { from, to: toStr };
  }
  if (range === "60d") {
    const from = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
    return { from, to: toStr };
  }
  return {};
}

export function mapCashFlowBuckets(
  raw: z.infer<typeof DashboardCashFlowResponseSchema> | undefined,
): CashFlowBucket[] {
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : (raw.buckets ?? raw.series ?? raw.data ?? []);
  return arr.map((rec) => ({
    label: String(rec.period ?? rec.label ?? rec.month ?? rec.date ?? ""),
    walletsKobo:
      Number(rec.toWallets ?? rec.wallets ?? rec.walletsAmount ?? rec.wallet ?? 0) || 0,
    beneficiariesKobo:
      Number(
        rec.toBeneficiaries ??
          rec.beneficiaries ??
          rec.beneficiariesAmount ??
          rec.beneficiary ??
          0,
      ) || 0,
  }));
}

export function computeSymmetricAxis(maxAbsNaira: number): {
  domain: [number, number];
  ticks: number[];
} {
  if (maxAbsNaira <= 0) {
    return {
      domain: [-65000, 65000],
      ticks: [-65000, -45000, -25000, 0, 25000, 45000, 65000],
    };
  }
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxAbsNaira)));
  const candidates = [1, 1.5, 2, 2.5, 3, 5, 6.5, 8, 10];
  let ceiling = candidates[candidates.length - 1]! * magnitude;
  for (const factor of candidates) {
    const candidate = factor * magnitude;
    if (candidate >= maxAbsNaira * 1.1) {
      ceiling = candidate;
      break;
    }
  }
  const top = Math.ceil(ceiling);
  const step1 = Math.round(top * 0.38);
  const step2 = Math.round(top * 0.69);
  return {
    domain: [-top, top],
    ticks: [-top, -step2, -step1, 0, step1, step2, top],
  };
}

export function formatYAxisTick(value: number): string {
  const n = Number(value);
  if (n === 0) return "₦0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}₦${Number.isInteger(m) ? m : m.toFixed(1)}m`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₦${Number.isInteger(k) ? k : k.toFixed(0)}k`;
  }
  return `${sign}₦${abs.toLocaleString("en-NG")}`;
}
