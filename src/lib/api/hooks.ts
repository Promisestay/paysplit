"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/lib/api/client";
import {
  AccentColorOptionSchema,
  BankSchema,
  BeneficiarySchema,
  CategorySchema,
  CountrySchema,
  DashboardCashFlowResponseSchema,
  DashboardSummarySchema,
  NotificationSchema,
  NotificationsListResponseSchema,
  SalaryAccountSchema,
  SetupIncomeResponseSchema,
  SetupProgressResponseSchema,
  SplitRuleSchema,
  TransactionSchema,
  TransactionsListResponseSchema,
  WalletSchema,
  formatAccentColorLabel,
  parseLenient,
} from "@/lib/api/schemas/common";
import { unwrapSplitRun, unwrapSplitRunsList } from "@/lib/api/split-run-helpers";

export const queryKeys = {
  countries: ["countries"] as const,
  categories: ["categories"] as const,
  banks: ["banks"] as const,
  accentColors: ["wallets", "accent-colors"] as const,
  kycStatus: ["kyc", "status"] as const,
  salaryAccount: ["salary-account"] as const,
  profile: ["users", "me", "profile"] as const,
  notificationPrefs: ["users", "me", "notification-preferences"] as const,
  setupIncome: ["setup", "income"] as const,
  setupProgress: ["setup", "progress"] as const,
  dashboardSummary: ["dashboard", "summary"] as const,
  dashboardCashFlow: (from?: string, to?: string) => ["dashboard", "cash-flow", from ?? "", to ?? ""] as const,
  wallets: ["wallets"] as const,
  walletDetail: (id: string) => ["wallets", id] as const,
  walletActivity: (params: Record<string, string | number | undefined>) =>
    ["wallets", "activity", params] as const,
  walletTransactions: (id: string, params: Record<string, string | number | undefined>) =>
    ["wallets", id, "transactions", params] as const,
  beneficiaries: (params: Record<string, string | number | undefined>) =>
    ["beneficiaries", params] as const,
  beneficiaryDetail: (id: string) => ["beneficiaries", id] as const,
  beneficiaryTransactions: (id: string, params: Record<string, string | number | undefined>) =>
    ["beneficiaries", id, "transactions", params] as const,
  splitRules: (params: Record<string, string | number | undefined>) =>
    ["split-rules", params] as const,
  splitRulesSummary: ["split-rules", "summary"] as const,
  splitRuleDetail: (id: string) => ["split-rules", id] as const,
  splitRuns: (params: Record<string, string | number | undefined>) =>
    ["split-runs", params] as const,
  splitRunDetail: (id: string) => ["split-runs", id] as const,
  transactions: (params: Record<string, string | number | undefined>) =>
    ["transactions", params] as const,
  transactionDetail: (id: string) => ["transactions", id] as const,
  notifications: (params: Record<string, string | number | boolean | undefined>) =>
    ["notifications", params] as const,
};

export function toQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "" && v !== "all_statuses") {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function extractItems<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.results)) return obj.results as T[];
    if (Array.isArray(obj.wallets)) return obj.wallets as T[];
    if (Array.isArray(obj.beneficiaries)) return obj.beneficiaries as T[];
    if (Array.isArray(obj.rules)) return obj.rules as T[];
    if (Array.isArray(obj.runs)) return obj.runs as T[];
    if (Array.isArray(obj.transactions)) return obj.transactions as T[];
    if (Array.isArray(obj.notifications)) return obj.notifications as T[];
  }
  return [];
}

export function extractMeta(raw: unknown): {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
} {
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    const meta = (
      typeof obj.pagination === "object" && obj.pagination !== null
        ? obj.pagination
        : typeof obj.meta === "object" && obj.meta !== null
          ? obj.meta
          : obj
    ) as Record<string, unknown>;
    const total = Number(meta.total ?? meta.totalCount ?? 0) || 0;
    const page = Number(meta.page ?? 1) || 1;
    const limit = Number(meta.limit ?? 10) || 10;
    const totalPages =
      Number(meta.totalPages ?? meta.pages ?? Math.max(1, Math.ceil(total / limit))) || 1;
    return { total, page, limit, totalPages };
  }
  return { total: 0, page: 1, limit: 10, totalPages: 1 };
}

export function useCountries() {
  return useQuery({
    queryKey: queryKeys.countries,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/kyc/countries");
      return parseLenient(z.array(CountrySchema), extractItems(raw), "kyc.countries");
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/categories");
      return parseLenient(z.array(CategorySchema), extractItems(raw), "categories");
    },
  });
}

export function useBanks(enabled = true) {
  return useQuery({
    queryKey: queryKeys.banks,
    staleTime: 60 * 60 * 1000,
    enabled,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/banks");
      return parseLenient(z.array(BankSchema), extractItems(raw), "banks");
    },
  });
}

export type AccentColorOption = z.infer<typeof AccentColorOptionSchema>;

export function useAccentColors(enabled = true) {
  return useQuery({
    queryKey: queryKeys.accentColors,
    staleTime: 60 * 60 * 1000,
    enabled,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/wallets/accent-colors");
      const items = extractItems<unknown>(raw);
      const parsed = items
        .map((item) => {
          if (typeof item === "string") {
            return { key: item, hex: null, label: formatAccentColorLabel(item) };
          }
          const result = AccentColorOptionSchema.safeParse(item);
          return result.success ? result.data : null;
        })
        .filter((item): item is AccentColorOption => Boolean(item));
      return parsed;
    },
  });
}

export function useKycStatus() {
  return useQuery({
    queryKey: queryKeys.kycStatus,
    queryFn: async () => {
      return apiRequest<Record<string, unknown>>("/kyc/status");
    },
  });
}

export function useSalaryAccount() {
  return useQuery({
    queryKey: queryKeys.salaryAccount,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/salary-account");
      return parseLenient(SalaryAccountSchema, raw, "salaryAccount");
    },
  });
}

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: async () => {
      return apiRequest<Record<string, unknown>>("/users/me/profile");
    },
  });
}

export function useIncome() {
  return useQuery({
    queryKey: queryKeys.setupIncome,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/setup/income");
      if (raw === null) return null;
      return parseLenient(SetupIncomeResponseSchema, raw, "setup.income");
    },
  });
}

export function useSetupProgress() {
  return useQuery({
    queryKey: queryKeys.setupProgress,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/setup/progress");
      return parseLenient(SetupProgressResponseSchema, raw, "setup.progress");
    },
  });
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: queryKeys.dashboardSummary,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/dashboard/summary");
      return parseLenient(DashboardSummarySchema, raw, "dashboard.summary");
    },
  });
}

export function useDashboardCashFlow(from?: string, to?: string) {
  return useQuery({
    queryKey: queryKeys.dashboardCashFlow(from, to),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(
        `/dashboard/cash-flow${toQueryString({ from, to })}`,
      );
      return parseLenient(DashboardCashFlowResponseSchema, raw, "dashboard.cashFlow");
    },
  });
}

export function useWallets() {
  return useQuery({
    queryKey: queryKeys.wallets,
    queryFn: async () => {
      const raw = await apiRequest<unknown>("/wallets");
      return parseLenient(z.array(WalletSchema), extractItems(raw), "wallets.list");
    },
  });
}

export function useWalletDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.walletDetail(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/wallets/${id}`);
      const obj =
        typeof raw === "object" && raw !== null && "wallet" in raw
          ? (raw as Record<string, unknown>).wallet
          : raw;
      return parseLenient(WalletSchema, obj, "wallets.detail");
    },
  });
}

export function useWalletActivity(params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: queryKeys.walletActivity(params),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/wallets/activity${toQueryString(params)}`);
      return {
        items: parseLenient(z.array(TransactionSchema), extractItems(raw), "wallets.activity"),
        meta: extractMeta(raw),
      };
    },
  });
}

export function useWalletTransactions(id: string, params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: queryKeys.walletTransactions(id, params),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/wallets/${id}/transactions${toQueryString(params)}`);
      return {
        items: parseLenient(z.array(TransactionSchema), extractItems(raw), "wallets.transactions"),
        meta: extractMeta(raw),
      };
    },
  });
}

export function useBeneficiaries(params: Record<string, string | number | undefined> = {}) {
  return useQuery({
    queryKey: queryKeys.beneficiaries(params),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/beneficiaries${toQueryString(params)}`);
      return {
        items: parseLenient(z.array(BeneficiarySchema), extractItems(raw), "beneficiaries.list"),
        meta: extractMeta(raw),
      };
    },
  });
}

export function useBeneficiaryDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.beneficiaryDetail(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/beneficiaries/${id}`);
      const obj =
        typeof raw === "object" && raw !== null && "beneficiary" in raw
          ? (raw as Record<string, unknown>).beneficiary
          : raw;
      return parseLenient(BeneficiarySchema, obj, "beneficiaries.detail");
    },
  });
}

export function useBeneficiaryTransactions(
  id: string,
  params: Record<string, string | number | undefined>,
) {
  return useQuery({
    queryKey: queryKeys.beneficiaryTransactions(id, params),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(
        `/beneficiaries/${id}/transactions${toQueryString(params)}`,
      );
      return {
        items: parseLenient(
          z.array(TransactionSchema),
          extractItems(raw),
          "beneficiaries.transactions",
        ),
        meta: extractMeta(raw),
      };
    },
  });
}

export function useSplitRules(params: Record<string, string | number | undefined> = {}) {
  return useQuery({
    queryKey: queryKeys.splitRules(params),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/split-rules${toQueryString(params)}`);
      return {
        items: parseLenient(z.array(SplitRuleSchema), extractItems(raw), "splitRules.list"),
        meta: extractMeta(raw),
      };
    },
  });
}

export function useSplitRulesSummary() {
  return useQuery({
    queryKey: queryKeys.splitRulesSummary,
    queryFn: async () => {
      return apiRequest<Record<string, unknown>>("/split-rules/summary");
    },
  });
}

export function useSplitRuleDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.splitRuleDetail(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/split-rules/${id}`);
      const obj =
        typeof raw === "object" && raw !== null && "rule" in raw
          ? (raw as Record<string, unknown>).rule
          : raw;
      return parseLenient(SplitRuleSchema, obj, "splitRules.detail");
    },
  });
}

export function useSplitRuns(params: Record<string, string | number | undefined> = {}) {
  return useQuery({
    queryKey: queryKeys.splitRuns(params),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/split-runs${toQueryString(params)}`);
      const { items, meta } = unwrapSplitRunsList(raw);
      return {
        items,
        meta: meta ?? extractMeta(raw),
      };
    },
  });
}

export function useSplitRunDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.splitRunDetail(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/split-runs/${id}`);
      return unwrapSplitRun(raw);
    },
  });
}

export function useTransactions(params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: queryKeys.transactions(params),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/transactions${toQueryString(params)}`);
      const parsed = parseLenient(TransactionsListResponseSchema, raw, "transactions.response");
      const items = parsed.data ?? parsed.items ?? parsed.transactions ?? extractItems(raw);
      return {
        items: parseLenient(z.array(TransactionSchema), items, "transactions.list"),
        meta: extractMeta(raw),
      };
    },
  });
}

export function useTransactionDetail(id: string | null) {
  return useQuery({
    queryKey: queryKeys.transactionDetail(id ?? ""),
    enabled: Boolean(id),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/transactions/${id}`);
      const obj =
        typeof raw === "object" && raw !== null && "transaction" in raw
          ? (raw as Record<string, unknown>).transaction
          : raw;
      return parseLenient(TransactionSchema, obj, "transactions.detail");
    },
  });
}

export function useNotifications(params: Record<string, string | number | boolean | undefined> = {}) {
  return useQuery({
    queryKey: queryKeys.notifications(params),
    queryFn: async () => {
      const raw = await apiRequest<unknown>(`/notifications${toQueryString(params)}`);
      const parsed = parseLenient(NotificationsListResponseSchema, raw, "notifications.response");
      const items = parsed.data ?? parsed.items ?? parsed.notifications ?? extractItems(raw);
      return {
        items: parseLenient(z.array(NotificationSchema), items, "notifications.list"),
        unreadCount: Number(parsed.unreadCount ?? 0) || 0,
        meta: extractMeta(raw),
      };
    },
  });
}
