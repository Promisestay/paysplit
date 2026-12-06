"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUp, ChevronRight, Eye, EyeOff } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SlowLoadingSlot } from "@/components/ui/skeleton";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useSplitRules, useWallets } from "@/lib/api/hooks";
import { useSalaryBaseline } from "@/lib/hooks/use-salary-baseline";
import { formatNgn } from "@/lib/money/kobo";
import { formatUtcDateLabel, isSalaryStillAwaited } from "@/lib/money/dates";
import { simulateSplitExecution } from "@/lib/money/split-engine";
import { maskIdentifier } from "@/lib/utils/mask";
import { cn } from "@/lib/utils/cn";

export function DashboardKpiRow({
  showTopOffset,
  onOpenAccountDetails,
}: {
  showTopOffset: boolean;
  onOpenAccountDetails: () => void;
}) {
  const [hideAccountNum, setHideAccountNum] = React.useState(true);
  const baseline = useSalaryBaseline();
  const walletsQuery = useWallets();
  const rulesQuery = useSplitRules({ limit: 50 });

  const { summaryQuery, salaryAccountQuery } = baseline;
  const summary = summaryQuery.data;
  const salaryAccount = salaryAccountQuery.data;
  const salaryBalanceKobo = baseline.salaryBalanceKobo;

  const activeRulesList = React.useMemo(
    () => (rulesQuery.data?.items ?? []).filter((r) => r.status === "active"),
    [rulesQuery.data?.items],
  );

  const configuredPerCycleKobo = React.useMemo(() => {
    if (baseline.baselineKobo !== null) {
      return simulateSplitExecution({
        rules: activeRulesList.map((r) => ({
          id: r.id,
          name: r.name,
          destinationType: r.destinationType,
          destinationId: r.walletId ?? r.beneficiaryId ?? r.destinationId ?? "",
          destinationName: r.destinationName ?? r.name,
          method: r.method,
          value: r.value,
          priority: r.priority,
          status: r.status,
          createdAt: r.createdAt ?? new Date().toISOString(),
        })),
        originalSalaryKobo: baseline.baselineKobo,
      }).totalAllocatedKobo;
    }
    return activeRulesList
      .filter((r) => r.method === "fixed")
      .reduce((sum, r) => sum + (Number.isFinite(r.value) ? Math.max(0, Math.trunc(r.value)) : 0), 0);
  }, [baseline.baselineKobo, activeRulesList]);

  const allocationPercentOfSalary =
    baseline.baselineKobo !== null && baseline.baselineKobo > 0
      ? Math.min(100, Math.round((configuredPerCycleKobo / baseline.baselineKobo) * 100))
      : null;

  const walletsList = walletsQuery.data ?? [];
  const totalWalletsKobo =
    Number(
      summary?.wallets?.total ??
        summary?.totalInWallets ??
        summary?.totalWalletBalance ??
        0,
    ) || walletsList.reduce((sum, w) => sum + (w.balance ?? 0), 0);
  const targetWalletCount =
    typeof summary?.wallets?.withTargetCount === "number"
      ? summary.wallets.withTargetCount
      : walletsList.filter((w) => (w.targetAmount ?? 0) > 0).length;

  const lastSalaryDateIso =
    typeof summary?.lastSalaryReceivedAt === "string" ? summary.lastSalaryReceivedAt : null;
  const salaryAwaited = isSalaryStillAwaited(baseline.paydayDay, lastSalaryDateIso);

  return (
    <div className={cn("mx-auto max-w-[1400px] lg:px-4", showTopOffset ? "!mt-11" : "")}>
      {summaryQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading balances and schedule" className="space-y-3">
          <SlowLoadingSlot isPending={summaryQuery.isPending} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr))]">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-card" />
            ))}
          </div>
        </div>
      ) : summaryQuery.isError ? (
        <ErrorState
          error={normalizeError(summaryQuery.error)}
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <section
          aria-label="Key balances and schedule"
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr))]"
        >
          <div className="flex flex-col justify-start pb-4 pt-4 sm:pt-7 lg:min-h-[184px] lg:pt-9">
            <p className="text-body text-text-primary">Salary Account Balance</p>
            <div className="mt-2.5 flex items-center gap-2.5">
              <p className="text-kpi font-semibold tabular-nums text-text-primary">
                {formatNgn(salaryBalanceKobo, { forceDecimals: true })}
              </p>
              <button
                type="button"
                aria-label={
                  hideAccountNum ? "Reveal salary account number" : "Mask salary account number"
                }
                onClick={() => setHideAccountNum((v) => !v)}
                className="inline-flex h-7 w-7 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary hover:bg-surface hover:text-text-primary"
              >
                {hideAccountNum ? (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-caption">
              <span className="tabular-nums text-text-secondary">
                {salaryAccount?.accountNumber
                  ? hideAccountNum
                    ? maskIdentifier(salaryAccount.accountNumber, 4)
                    : salaryAccount.accountNumber
                  : "Not issued yet"}
                {salaryAccount?.accountName ? ` ${salaryAccount.accountName}` : ""}
              </span>
              <button
                type="button"
                onClick={onOpenAccountDetails}
                className="font-medium text-primary-text hover:underline"
              >
                View Account Details
              </button>
            </div>
          </div>

          <Card tint className="flex min-h-[184px] flex-col justify-between border-sky-100 p-5 shadow-none">
            <div className="flex items-center justify-between gap-2">
              <p className="text-body text-text-primary">Split Allocation</p>
              <Link
                href="/split-rules"
                aria-label="View split rules"
                className="inline-flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div>
              <p className="text-kpi font-semibold tabular-nums text-text-primary">
                {formatNgn(configuredPerCycleKobo, { forceDecimals: true })}
              </p>
              <p className="mt-0.5 text-caption text-text-secondary">
                Configured per cycle{" "}
                {activeRulesList.length === 0
                  ? "(no set rule)"
                  : `(${activeRulesList.length} ${activeRulesList.length === 1 ? "Split" : "Splits"} running)`}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 text-caption">
              <span className="text-text-secondary">
                Allocated this cycle (confirmed):{" "}
                <strong className="font-medium tabular-nums text-text-primary">
                  {formatNgn(baseline.confirmedAllocatedThisCycleKobo, { forceDecimals: true })}
                </strong>
              </span>
              {allocationPercentOfSalary !== null && allocationPercentOfSalary > 0 ? (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-0.5 font-medium",
                    baseline.source === "confirmed" ? "text-status-success" : "text-text-secondary",
                  )}
                >
                  {baseline.source === "confirmed" ? (
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : null}
                  {allocationPercentOfSalary}% of{" "}
                  {baseline.source === "confirmed" ? "Salary" : "Expected Salary"}
                </span>
              ) : null}
            </div>
          </Card>

          <Card tint className="flex min-h-[184px] flex-col justify-between border-sky-100 p-5 shadow-none">
            <div className="flex items-center justify-between gap-2">
              <p className="text-body text-text-primary">Total in Wallets</p>
              <Link
                href="/destinations?tab=wallets"
                aria-label="View Wallets"
                className="inline-flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-kpi font-semibold tabular-nums text-text-primary">
              {formatNgn(totalWalletsKobo, { forceDecimals: true })}
            </p>
            <div className="flex items-center justify-between gap-2 text-caption">
              <span className="text-text-secondary">Active wallets</span>
              <span className="font-medium text-text-primary">
                {walletsList.length === 0
                  ? "No wallet created"
                  : `${targetWalletCount} Target wallets`}
              </span>
            </div>
          </Card>

          <Card tint className="flex min-h-[184px] flex-col justify-between border-sky-100 p-5 shadow-none">
            <div className="flex items-center justify-between gap-2">
              <p className="text-body text-text-primary">Expected Next Split Run</p>
              <Link
                href="/settings"
                aria-label="Edit expected salary date"
                className="inline-flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-kpi font-semibold tabular-nums text-text-primary">
              {baseline.nextExpectedDate ? formatUtcDateLabel(baseline.nextExpectedDate) : "Not set"}
            </p>
            <div className="flex items-center justify-between gap-2 text-caption">
              <span className="text-text-secondary">Fund Status:</span>
              <StatusBadge
                status={
                  salaryAwaited ? "pending" : salaryBalanceKobo > 0 ? "available" : "unavailable"
                }
                labelOverride={
                  salaryAwaited
                    ? "Salary still awaited"
                    : salaryBalanceKobo > 0
                      ? "Available"
                      : "Unavailable"
                }
              />
            </div>
          </Card>
        </section>
      )}
    </div>
  );
}
