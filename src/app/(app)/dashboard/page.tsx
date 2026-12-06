"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { CardSkeleton } from "@/components/ui/skeleton";
import { SectionErrorBoundary } from "@/components/ui/section-error-boundary";
import { SetupChecklistModal } from "@/components/onboarding/setup-checklist-modal";
import { WalletFormModal } from "@/components/destinations/wallet-form-modal";
import { RunNowModal } from "@/components/split-rules/run-now-modal";
import { DashboardHero } from "@/components/dashboard/dashboard-hero";
import { DashboardOnboardingBanner } from "@/components/dashboard/dashboard-onboarding-banner";
import { DashboardAlerts } from "@/components/dashboard/dashboard-alerts";
import { DashboardKpiRow } from "@/components/dashboard/dashboard-kpi-row";
import { CashFlowChart } from "@/components/dashboard/cash-flow-chart";
import { SalaryPartitionDonut } from "@/components/dashboard/salary-partition-donut";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";
import { DashboardWalletsCard } from "@/components/dashboard/dashboard-wallets-card";
import { SalaryAccountModal } from "@/components/dashboard/salary-account-modal";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { useSession } from "@/context/session-context";
import { useNotifications, useSplitRules } from "@/lib/api/hooks";
import {
  shouldShowBelowHalfAutoSplitNotice,
  useOnboardingBanner,
  useSalaryBaseline,
} from "@/lib/hooks/use-salary-baseline";
import { isSalaryStillAwaited } from "@/lib/money/dates";
import { isKycApproved, normalizeKycStatusLabel } from "@/lib/utils/mask";
import { TransactionSchema } from "@/lib/api/schemas/common";

type TxItem = z.infer<typeof TransactionSchema>;

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, onboarding } = useSession();

  const [setupModalOpen, setSetupModalOpen] = React.useState(false);
  const handledSetupParamRef = React.useRef(false);
  const [walletModalOpen, setWalletModalOpen] = React.useState(false);
  const [accountModalOpen, setAccountModalOpen] = React.useState(false);
  const [runNowOpen, setRunNowOpen] = React.useState(false);
  const [selectedTx, setSelectedTx] = React.useState<TxItem | null>(null);

  const baseline = useSalaryBaseline();
  const rulesQuery = useSplitRules({ limit: 50 });
  const notificationsQuery = useNotifications({ page: 1, limit: 6 });

  const summary = baseline.summaryQuery.data;
  const salaryAccount = baseline.salaryAccountQuery.data;
  const kycStatus = String(
    summary?.onboarding?.kycStatus ??
      summary?.kycStatus ??
      user?.kycStatus ??
      onboarding?.kycStatus ??
      "not_started",
  );
  const kycOk = isKycApproved(kycStatus);
  const kycLabel = normalizeKycStatusLabel(kycStatus);
  const onboardingBanner = useOnboardingBanner(kycStatus);

  React.useEffect(() => {
    const setupParam = searchParams.get("setup");
    if (setupParam !== "1" || handledSetupParamRef.current || onboardingBanner.progressQuery.isPending) {
      return;
    }
    handledSetupParamRef.current = true;
    if (!onboardingBanner.setupCompleted) {
      setSetupModalOpen(true);
    }
    router.replace("/dashboard", { scroll: false });
  }, [
    searchParams,
    onboardingBanner.progressQuery.isPending,
    onboardingBanner.setupCompleted,
    router,
  ]);

  const activeRulesList = React.useMemo(
    () => (rulesQuery.data?.items ?? []).filter((r) => r.status === "active"),
    [rulesQuery.data?.items],
  );
  const accountActive = (salaryAccount?.status ?? "").toLowerCase() === "active";
  const salaryBalanceKobo = baseline.salaryBalanceKobo;
  const canRunNow = kycOk && accountActive && salaryBalanceKobo > 0 && activeRulesList.length > 0;
  const runNowDisabledReason = !kycOk
    ? "Complete KYC verification to unlock Run Now"
    : !accountActive
      ? "Salary account must be active before running splits"
      : salaryBalanceKobo <= 0
        ? "No unallocated salary funds currently available"
        : activeRulesList.length === 0
          ? "Activate at least one split rule first"
          : undefined;

  const lastSalaryDateIso =
    typeof summary?.lastSalaryReceivedAt === "string" ? summary.lastSalaryReceivedAt : null;
  const salaryAwaited = isSalaryStillAwaited(baseline.paydayDay, lastSalaryDateIso);
  const showBelowHalfNotice = shouldShowBelowHalfAutoSplitNotice({
    salaryBalanceKobo,
    expectedSalaryKobo: baseline.expectedSalaryKobo,
    confirmedAllocatedThisCycleKobo: baseline.confirmedAllocatedThisCycleKobo,
    notifications: notificationsQuery.data?.items,
  });

  return (
    <div className="w-full overflow-x-clip pb-6">
      <SectionErrorBoundary sectionLabel="Dashboard Hero">
        <DashboardHero
          firstName={user?.firstName ?? "there"}
          kycOk={kycOk}
          canRunNow={canRunNow}
          runNowDisabledReason={runNowDisabledReason}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onOpenRunNow={() => setRunNowOpen(true)}
        />
      </SectionErrorBoundary>

      <div className="mx-auto mt-5 max-w-[1440px] space-y-5 px-4 sm:px-6 lg:px-5">
        <SectionErrorBoundary sectionLabel="Onboarding Banner">
          <DashboardOnboardingBanner
            banner={onboardingBanner}
            kycLabel={kycLabel}
            onContinueSetup={() => setSetupModalOpen(true)}
          />
        </SectionErrorBoundary>

        <SectionErrorBoundary sectionLabel="Dashboard Alerts">
          <DashboardAlerts
            salaryAccount={salaryAccount}
            showBelowHalfNotice={showBelowHalfNotice}
            salaryAwaited={salaryAwaited}
            nextExpectedDate={baseline.nextExpectedDate}
            canRunNow={canRunNow}
            onOpenAccountDetails={() => setAccountModalOpen(true)}
            onOpenRunNow={() => setRunNowOpen(true)}
          />
        </SectionErrorBoundary>

        <SectionErrorBoundary sectionLabel="Key Balances and Schedule">
          <DashboardKpiRow
            showTopOffset={onboardingBanner.showBanner}
            onOpenAccountDetails={() => setAccountModalOpen(true)}
          />
        </SectionErrorBoundary>

        <section
          aria-label="Cash flow, salary partition, recent activity, and wallets"
          className="mx-auto max-w-[1400px] overflow-hidden rounded-card border border-border bg-surface p-4"
        >
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <SectionErrorBoundary sectionLabel="Cash Flow Chart">
              <React.Suspense fallback={<CardSkeleton rows={5} label="Loading cash flow chart" />}>
                <CashFlowChart />
              </React.Suspense>
            </SectionErrorBoundary>

            <SectionErrorBoundary sectionLabel="Salary Partition">
              <React.Suspense fallback={<CardSkeleton rows={4} label="Loading salary partition" />}>
                <SalaryPartitionDonut />
              </React.Suspense>
            </SectionErrorBoundary>

            <SectionErrorBoundary sectionLabel="Recent Activity">
              <RecentActivityCard onSelectTx={setSelectedTx} />
            </SectionErrorBoundary>

            <SectionErrorBoundary sectionLabel="Wallets">
              <DashboardWalletsCard onOpenCreateWallet={() => setWalletModalOpen(true)} />
            </SectionErrorBoundary>
          </div>
        </section>

        <SectionErrorBoundary sectionLabel="Setup Checklist Modal">
          <SetupChecklistModal
            open={setupModalOpen}
            onOpenChange={setSetupModalOpen}
            kycStatus={kycStatus}
            initialStep={onboardingBanner.firstUnfinishedStep}
          />
        </SectionErrorBoundary>

        <SectionErrorBoundary sectionLabel="Create Wallet Modal">
          <WalletFormModal open={walletModalOpen} onOpenChange={setWalletModalOpen} />
        </SectionErrorBoundary>

        <SectionErrorBoundary sectionLabel="Salary Account Modal">
          <SalaryAccountModal
            open={accountModalOpen}
            onOpenChange={setAccountModalOpen}
            salaryAccount={salaryAccount}
            kycApproved={kycOk}
          />
        </SectionErrorBoundary>

        <SectionErrorBoundary sectionLabel="Run Now Modal">
          <RunNowModal
            open={runNowOpen}
            onOpenChange={setRunNowOpen}
            availableBalanceKobo={salaryBalanceKobo}
            rules={activeRulesList.map((r) => ({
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
            }))}
          />
        </SectionErrorBoundary>

        <SectionErrorBoundary sectionLabel="Transaction Details Modal">
          <TransactionDetailModal
            transactionId={selectedTx?.id ?? null}
            fallbackTx={selectedTx}
            open={Boolean(selectedTx)}
            onOpenChange={(open) => {
              if (!open) setSelectedTx(null);
            }}
          />
        </SectionErrorBoundary>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <React.Suspense fallback={<CardSkeleton rows={5} />}>
      <DashboardContent />
    </React.Suspense>
  );
}
