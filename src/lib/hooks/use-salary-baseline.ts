"use client";

import * as React from "react";
import { z } from "zod";
import {
  useBeneficiaries,
  useDashboardSummary,
  useIncome,
  useSalaryAccount,
  useSetupProgress,
  useSplitRules,
  useSplitRuns,
  useWallets,
} from "@/lib/api/hooks";
import {
  DashboardSummarySchema,
  IncomeSchema,
  NotificationSchema,
  SalaryAccountSchema,
  SetupProgressResponseSchema,
  SplitRunSchema,
} from "@/lib/api/schemas/common";
import { getNextExpectedSalaryDate } from "@/lib/money/dates";
import { deriveSplitRunMetrics } from "@/lib/api/split-run-helpers";

export type SalaryBaselineSource = "confirmed" | "expected" | "none";
export type OnboardingStepKey = "income" | "wallet" | "beneficiary" | "rule";

export interface SalaryBaselineState {
  baselineKobo: number | null;
  source: SalaryBaselineSource;
  confirmedSalaryKobo: number | null;
  expectedSalaryKobo: number | null;
  salaryBalanceKobo: number;
  confirmedAllocatedThisCycleKobo: number;
  paydayDay: number | null;
  nextExpectedDate: Date | null;
}

export interface OnboardingBannerState {
  showBanner: boolean;
  kycOk: boolean;
  kycKey: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref?: string;
  opensSetupModal: boolean;
  firstUnfinishedStep: OnboardingStepKey;
  completedCount: number;
  totalSteps: number;
  setupCompleted: boolean;
  showKycStatusBadge: boolean;
}

type IncomeData = z.infer<typeof IncomeSchema>;
type SalaryAccountData = z.infer<typeof SalaryAccountSchema>;
type SplitRunData = z.infer<typeof SplitRunSchema>;
type SetupProgressData = z.infer<typeof SetupProgressResponseSchema>;
type DashboardSummaryData = z.infer<typeof DashboardSummarySchema>;
type NotificationData = z.infer<typeof NotificationSchema>;

function positiveNumberOrNull(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function nonNegativeNumber(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

function parseIsoDateOrNull(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isSucceededRunStatus(status: unknown): boolean {
  const s = String(status ?? "").toLowerCase();
  return s === "completed" || s === "succeeded" || s === "success" || s === "partial";
}

export function resolveNextExpectedSplitDate({
  income,
  summary,
  referenceDate,
}: {
  income: IncomeData | null | undefined;
  summary?: DashboardSummaryData | Record<string, unknown> | null;
  referenceDate?: Date;
}): { paydayDay: number | null; nextExpectedDate: Date | null } {
  const summaryObj = (summary ?? {}) as Record<string, unknown>;
  const summaryIncome = (
    typeof summaryObj.income === "object" && summaryObj.income !== null ? summaryObj.income : null
  ) as Record<string, unknown> | null;
  const summaryNextSplitRun = (
    typeof summaryObj.nextSplitRun === "object" && summaryObj.nextSplitRun !== null
      ? summaryObj.nextSplitRun
      : null
  ) as Record<string, unknown> | null;

  const paydayFromIncome =
    typeof income?.paydayDay === "number" && income.paydayDay >= 1 && income.paydayDay <= 31
      ? income.paydayDay
      : null;

  const paydayFromSummary =
    income === undefined
      ? typeof summaryIncome?.paydayDay === "number" &&
        summaryIncome.paydayDay >= 1 &&
        summaryIncome.paydayDay <= 31
        ? summaryIncome.paydayDay
        : typeof summaryObj.paydayDay === "number" &&
            summaryObj.paydayDay >= 1 &&
            summaryObj.paydayDay <= 31
          ? summaryObj.paydayDay
          : null
      : null;

  const paydayDay = paydayFromIncome ?? paydayFromSummary;
  if (paydayDay !== null) {
    return {
      paydayDay,
      nextExpectedDate: getNextExpectedSalaryDate(paydayDay, referenceDate),
    };
  }

  const nextDate =
    parseIsoDateOrNull(income?.nextPayday) ??
    (income === undefined ? parseIsoDateOrNull(summaryNextSplitRun?.date) : null);

  return {
    paydayDay: null,
    nextExpectedDate: nextDate,
  };
}

export function computeSalaryBaseline({
  income,
  summary,
  salaryAccount,
  runs,
  referenceDate,
}: {
  income: IncomeData | null | undefined;
  summary?: DashboardSummaryData | Record<string, unknown> | null;
  salaryAccount?: SalaryAccountData | null;
  runs?: SplitRunData[];
  referenceDate?: Date;
}): SalaryBaselineState {
  const summaryObj = (summary ?? {}) as Record<string, unknown>;
  const summarySalaryAccount = (
    typeof summaryObj.salaryAccount === "object" && summaryObj.salaryAccount !== null
      ? summaryObj.salaryAccount
      : {}
  ) as Record<string, unknown>;
  const summarySplitAllocation = (
    typeof summaryObj.splitAllocation === "object" && summaryObj.splitAllocation !== null
      ? summaryObj.splitAllocation
      : {}
  ) as Record<string, unknown>;
  const summaryIncome = (
    typeof summaryObj.income === "object" && summaryObj.income !== null ? summaryObj.income : null
  ) as Record<string, unknown> | null;

  const salaryBalanceKobo = nonNegativeNumber(
    summarySalaryAccount.balance ??
      summaryObj.salaryAccountBalance ??
      summaryObj.balance ??
      salaryAccount?.availableBalance ??
      salaryAccount?.balance ??
      0,
  );

  const succeededRuns = (runs ?? []).filter((r) => isSucceededRunStatus(r.status));
  const latestSucceededRun = succeededRuns[0];
  const latestMetrics = latestSucceededRun ? deriveSplitRunMetrics(latestSucceededRun) : null;

  const confirmedAllocatedFromSummary = nonNegativeNumber(
    summarySplitAllocation.amount ??
      (typeof summaryObj.splitAllocation === "number" ? summaryObj.splitAllocation : undefined) ??
      summaryObj.totalAllocated,
  );

  const confirmedAllocatedThisCycleKobo =
    confirmedAllocatedFromSummary > 0
      ? confirmedAllocatedFromSummary
      : nonNegativeNumber(latestMetrics?.salaryUsedKobo ?? 0);

  const confirmedFromSummary =
    positiveNumberOrNull(summaryObj.salaryReceived) ??
    positiveNumberOrNull(summaryObj.periodSalaryReceived) ??
    positiveNumberOrNull(summaryObj.confirmedSalary);

  const confirmedFromRun = latestMetrics
    ? positiveNumberOrNull(latestMetrics.baseAmountKobo ?? latestMetrics.availableAmountKobo)
    : null;

  const confirmedFromBalance = salaryBalanceKobo > 0 ? salaryBalanceKobo : null;
  const confirmedSalaryKobo = confirmedFromSummary ?? confirmedFromRun ?? confirmedFromBalance;

  const expectedSalaryKobo =
    income !== undefined
      ? positiveNumberOrNull(income?.monthlyAmount)
      : positiveNumberOrNull(summaryIncome?.monthlyAmount);

  const baselineKobo = confirmedSalaryKobo ?? expectedSalaryKobo ?? null;
  const source: SalaryBaselineSource =
    confirmedSalaryKobo !== null ? "confirmed" : expectedSalaryKobo !== null ? "expected" : "none";

  const { paydayDay, nextExpectedDate } = resolveNextExpectedSplitDate({
    income,
    summary: summaryObj,
    referenceDate,
  });

  return {
    baselineKobo,
    source,
    confirmedSalaryKobo,
    expectedSalaryKobo,
    salaryBalanceKobo,
    confirmedAllocatedThisCycleKobo,
    paydayDay,
    nextExpectedDate,
  };
}

export function resolveOnboardingBannerState({
  kycStatus,
  progressData,
  fallbackChecklist,
}: {
  kycStatus: string;
  progressData?: SetupProgressData | Record<string, unknown> | null;
  fallbackChecklist?: {
    salaryDateSet: boolean;
    hasWallet: boolean;
    hasBeneficiary: boolean;
    hasSplitRule: boolean;
  };
}): OnboardingBannerState {
  const kycKey = kycStatus.toLowerCase().trim().replace(/[\s-]+/g, "_") || "not_started";
  const kycOk = kycKey === "approved" || kycKey === "verified";

  const onboardingObj = (
    progressData && typeof progressData === "object" && "onboarding" in progressData && progressData.onboarding
      ? progressData.onboarding
      : progressData ?? {}
  ) as Record<string, unknown>;

  const checklistObj = (
    typeof onboardingObj.setupChecklist === "object" && onboardingObj.setupChecklist !== null
      ? onboardingObj.setupChecklist
      : null
  ) as Record<string, unknown> | null;

  const progressObj = (
    typeof onboardingObj.progress === "object" && onboardingObj.progress !== null
      ? onboardingObj.progress
      : null
  ) as Record<string, unknown> | null;

  const stepFlags: Array<{ key: OnboardingStepKey; done: boolean }> = [
    {
      key: "income",
      done: checklistObj
        ? Boolean(checklistObj.salaryDateSet)
        : Boolean(fallbackChecklist?.salaryDateSet),
    },
    {
      key: "wallet",
      done: checklistObj ? Boolean(checklistObj.hasWallet) : Boolean(fallbackChecklist?.hasWallet),
    },
    {
      key: "beneficiary",
      done: checklistObj
        ? Boolean(checklistObj.hasBeneficiary)
        : Boolean(fallbackChecklist?.hasBeneficiary),
    },
    {
      key: "rule",
      done: checklistObj
        ? Boolean(checklistObj.hasSplitRule)
        : Boolean(fallbackChecklist?.hasSplitRule),
    },
  ];

  const completedCount = stepFlags.filter((s) => s.done).length;
  const totalSteps = 4;
  const setupCompleted = checklistObj
    ? Boolean(checklistObj.completed) || completedCount === totalSteps
    : Boolean(progressObj?.setupCompleted) || completedCount === totalSteps;
  const firstUnfinishedStep = stepFlags.find((s) => !s.done)?.key ?? "income";

  if (kycOk && setupCompleted) {
    return {
      showBanner: false,
      kycOk: true,
      kycKey,
      title: "",
      description: "",
      ctaLabel: "",
      opensSetupModal: false,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted: true,
      showKycStatusBadge: false,
    };
  }

  if (kycOk) {
    return {
      showBanner: true,
      kycOk: true,
      kycKey,
      title: `Finish setting up your salary splits (${completedCount} of ${totalSteps} steps done)`,
      description:
        "Add your expected salary, wallets, beneficiaries, and split rules so automated salary partitions are ready.",
      ctaLabel: "Continue setup",
      opensSetupModal: true,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted: false,
      showKycStatusBadge: false,
    };
  }

  if (kycKey === "in_progress") {
    return {
      showBanner: true,
      kycOk: false,
      kycKey,
      title: "Resume identity verification",
      description:
        "Verify your identity to get a salary account and unlock rule activation, Run Now, Beneficiary payouts, and Wallet-to-salary moves.",
      ctaLabel: "Resume KYC",
      ctaHref: "/onboarding/kyc",
      opensSetupModal: false,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted,
      showKycStatusBadge: true,
    };
  }

  if (kycKey === "pending_review") {
    return {
      showBanner: true,
      kycOk: false,
      kycKey,
      title: "Identity verification under review",
      description:
        "Your KYC submission is pending review. Your salary account and split activation will unlock once verification is approved.",
      ctaLabel: "View KYC Status",
      ctaHref: "/onboarding/kyc",
      opensSetupModal: false,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted,
      showKycStatusBadge: true,
    };
  }

  if (kycKey === "action_required") {
    return {
      showBanner: true,
      kycOk: false,
      kycKey,
      title: "Identity verification needs attention",
      description:
        "Additional verification details are required before we can approve your identity and issue your salary account.",
      ctaLabel: "Update KYC",
      ctaHref: "/onboarding/kyc",
      opensSetupModal: false,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted,
      showKycStatusBadge: true,
    };
  }

  if (kycKey === "rejected") {
    return {
      showBanner: true,
      kycOk: false,
      kycKey,
      title: "Identity verification declined",
      description:
        "Your verification submission was declined. Review the feedback and resubmit your KYC details to unlock automated splits.",
      ctaLabel: "Resubmit KYC",
      ctaHref: "/onboarding/kyc",
      opensSetupModal: false,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted,
      showKycStatusBadge: true,
    };
  }

  if (kycKey === "re_verification_required") {
    return {
      showBanner: true,
      kycOk: false,
      kycKey,
      title: "Identity re-verification required",
      description:
        "Re-verify your identity to restore automated split execution and salary account operations.",
      ctaLabel: "Complete Re-verification",
      ctaHref: "/onboarding/kyc",
      opensSetupModal: false,
      firstUnfinishedStep,
      completedCount,
      totalSteps,
      setupCompleted,
      showKycStatusBadge: true,
    };
  }

  return {
    showBanner: true,
    kycOk: false,
    kycKey,
    title: "Complete identity verification",
    description:
      "Verify your identity to get a salary account and unlock rule activation, Run Now, Beneficiary payouts, and Wallet-to-salary moves.",
    ctaLabel: "Start KYC",
    ctaHref: "/onboarding/kyc",
    opensSetupModal: false,
    firstUnfinishedStep,
    completedCount,
    totalSteps,
    setupCompleted,
    showKycStatusBadge: true,
  };
}

export function shouldShowBelowHalfAutoSplitNotice({
  salaryBalanceKobo,
  expectedSalaryKobo,
  confirmedAllocatedThisCycleKobo,
  notifications,
}: {
  salaryBalanceKobo: number;
  expectedSalaryKobo: number | null;
  confirmedAllocatedThisCycleKobo: number;
  notifications?: NotificationData[];
}): boolean {
  if (salaryBalanceKobo <= 0) return false;
  const latestSalaryNotice = (notifications ?? []).find(
    (n) => (n.type ?? "").toLowerCase() === "salary_received",
  );
  if (latestSalaryNotice?.data?.autoSplit === false) {
    return true;
  }
  if (
    expectedSalaryKobo !== null &&
    expectedSalaryKobo > 0 &&
    salaryBalanceKobo < expectedSalaryKobo / 2 &&
    confirmedAllocatedThisCycleKobo === 0
  ) {
    return true;
  }
  return false;
}

export function useSalaryBaseline() {
  const incomeQuery = useIncome();
  const summaryQuery = useDashboardSummary();
  const salaryAccountQuery = useSalaryAccount();
  const runsQuery = useSplitRuns({ page: 1, limit: 10 });

  const state = React.useMemo(
    () =>
      computeSalaryBaseline({
        income: incomeQuery.data,
        summary: summaryQuery.data,
        salaryAccount: salaryAccountQuery.data,
        runs: runsQuery.data?.items,
      }),
    [incomeQuery.data, summaryQuery.data, salaryAccountQuery.data, runsQuery.data?.items],
  );

  return {
    ...state,
    isPending: incomeQuery.isPending || summaryQuery.isPending,
    incomeQuery,
    summaryQuery,
    salaryAccountQuery,
    runsQuery,
  };
}

export function useOnboardingBanner(kycStatus: string) {
  const progressQuery = useSetupProgress();
  const incomeQuery = useIncome();
  const walletsQuery = useWallets();
  const beneficiariesQuery = useBeneficiaries({ limit: 1 });
  const rulesQuery = useSplitRules({ limit: 1 });

  const banner = React.useMemo(
    () =>
      resolveOnboardingBannerState({
        kycStatus,
        progressData: progressQuery.data,
        fallbackChecklist: {
          salaryDateSet: Boolean(incomeQuery.data),
          hasWallet: (walletsQuery.data ?? []).length > 0,
          hasBeneficiary: (beneficiariesQuery.data?.items ?? []).length > 0,
          hasSplitRule: (rulesQuery.data?.items ?? []).length > 0,
        },
      }),
    [
      kycStatus,
      progressQuery.data,
      incomeQuery.data,
      walletsQuery.data,
      beneficiariesQuery.data?.items,
      rulesQuery.data?.items,
    ],
  );

  return {
    ...banner,
    progressQuery,
  };
}
