"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  Split,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AlertBanner } from "@/components/ui/alert-banner";
import { SplitRuleModal } from "@/components/split-rules/split-rule-modal";
import { RunNowModal } from "@/components/split-rules/run-now-modal";
import { useSession } from "@/context/session-context";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import {
  queryKeys,
  useNotifications,
  useSalaryAccount,
  useSplitRules,
  useSplitRuns,
} from "@/lib/api/hooks";
import { shouldShowBelowHalfAutoSplitNotice, useSalaryBaseline } from "@/lib/hooks/use-salary-baseline";
import { formatNgn } from "@/lib/money/kobo";
import { simulateSplitExecution, sortRulesDeterministically } from "@/lib/money/split-engine";
import { formatLocalDateTimeLabel, formatUtcDateLabel } from "@/lib/money/dates";
import { formatSplitRunTrigger } from "@/lib/api/formatters";
import { deriveSplitRunMetrics, mapSplitRunStatus } from "@/lib/api/split-run-helpers";
import { MoneyAmount } from "@/components/ui/money-amount";
import { isKycApproved } from "@/lib/utils/mask";
import { cn } from "@/lib/utils/cn";
import { SplitRuleSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type SplitRuleItem = z.infer<typeof SplitRuleSchema>;

const SEGMENT_CLASSES = [
  "bg-primary",
  "bg-[#35E0E6]",
  "hatch-dark",
  "bg-[#0B3C6E]",
  "bg-[#1B3FA8]",
  "hatch-blue",
];

function SplitRulesContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, onboarding } = useSession();

  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "paused">("all");
  const [search, setSearch] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingRule, setEditingRule] = React.useState<SplitRuleItem | null>(null);
  const [preType, setPreType] = React.useState<"wallet" | "beneficiary" | undefined>();
  const [preDestId, setPreDestId] = React.useState<string | undefined>();
  const [deletingRule, setDeletingRule] = React.useState<SplitRuleItem | null>(null);
  const [runNowOpen, setRunNowOpen] = React.useState(false);
  const [actionError, setActionError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [handledDeepLink, setHandledDeepLink] = React.useState(false);

  const rulesQuery = useSplitRules({
    limit: 100,
    status: statusFilter,
    search: search || undefined,
  });
  const allRulesQuery = useSplitRules({ limit: 100 });
  const runsQuery = useSplitRuns({ page: 1, limit: 10 });
  const notificationsQuery = useNotifications({ page: 1, limit: 6 });
  const salaryAccountQuery = useSalaryAccount();
  const baseline = useSalaryBaseline();

  const kycStatus = String(user?.kycStatus ?? onboarding?.kycStatus ?? "not_started");
  const kycOk = isKycApproved(kycStatus);
  const salaryAccount = salaryAccountQuery.data;
  const accountActive = (salaryAccount?.status ?? "").toLowerCase() === "active";
  const salaryBalanceKobo = baseline.salaryBalanceKobo;

  React.useEffect(() => {
    if (handledDeepLink || allRulesQuery.isPending) return;
    const action = searchParams.get("action");
    const destType = searchParams.get("destinationType");
    const destId = searchParams.get("destinationId");
    if (action === "create") {
      const existing = (allRulesQuery.data?.items ?? []).find(
        (r) =>
          (destType === "wallet" && r.walletId === destId) ||
          (destType === "beneficiary" && r.beneficiaryId === destId) ||
          r.destinationId === destId,
      );
      if (existing) {
        setEditingRule(existing);
        setPreType(undefined);
        setPreDestId(undefined);
      } else {
        setEditingRule(null);
        setPreType(destType === "beneficiary" ? "beneficiary" : destType === "wallet" ? "wallet" : undefined);
        setPreDestId(destId ?? undefined);
      }
      setModalOpen(true);
      setHandledDeepLink(true);
    } else if (action === "run-now" && kycOk && accountActive && salaryBalanceKobo > 0) {
      setRunNowOpen(true);
      setHandledDeepLink(true);
    }
  }, [handledDeepLink, searchParams, allRulesQuery.isPending, allRulesQuery.data, kycOk, accountActive, salaryBalanceKobo]);

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: "active" | "paused" }) =>
      apiRequest(`/split-rules/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitRulesSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
    },
    onError: (err) => setActionError(normalizeError(err)),
  });

  const priorityMutation = useMutation({
    mutationFn: ({ id, priority }: { id: string; priority: number }) =>
      apiRequest(`/split-rules/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ priority }),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitRulesSummary });
    },
    onError: (err) => setActionError(normalizeError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/split-rules/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeletingRule(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitRulesSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
    },
    onError: (err) => setActionError(normalizeError(err)),
  });

  const baselineSalaryKobo = baseline.baselineKobo;
  const baselineSource = baseline.source;

  const allRules = allRulesQuery.data?.items ?? [];
  const activeRules = allRules.filter((r) => r.status === "active");
  const simulation =
    baselineSalaryKobo !== null
      ? simulateSplitExecution({
          rules: activeRules.map((r) => ({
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
          originalSalaryKobo: baselineSalaryKobo,
        })
      : null;

  const fixedActiveTotalKobo = activeRules
    .filter((r) => r.method === "fixed")
    .reduce((sum, r) => sum + (Number.isFinite(r.value) ? Math.max(0, Math.trunc(r.value)) : 0), 0);

  const displayedRules = sortRulesDeterministically(
    (rulesQuery.data?.items ?? []).map((r) => ({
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
  );

  const ruleMap = new Map((rulesQuery.data?.items ?? []).map((r) => [r.id, r]));
  const nextExpectedDate = baseline.nextExpectedDate;

  const canRunNow = kycOk && accountActive && salaryBalanceKobo > 0 && activeRules.length > 0;
  const runNowReason = !kycOk
    ? "Complete KYC verification to unlock Run Now"
    : !accountActive
      ? "Salary account must be active before running splits"
      : salaryBalanceKobo <= 0
        ? "No unallocated salary funds currently available"
        : activeRules.length === 0
          ? "Activate at least one split rule first"
          : undefined;

  const allocatedPct =
    baselineSalaryKobo !== null && baselineSalaryKobo > 0 && simulation
      ? Math.min(100, Math.round((simulation.totalAllocatedKobo / baselineSalaryKobo) * 100))
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-text-primary">Split Rules</h1>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            / <span>Split Rules</span>
          </nav>
        </div>

        <div className="flex flex-col items-start gap-1 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              aria-disabled={!canRunNow}
              aria-describedby={!canRunNow && runNowReason ? "split-rules-run-now-reason" : undefined}
              title={runNowReason}
              onClick={() => {
                if (!canRunNow) return;
                setRunNowOpen(true);
              }}
            >
              {!kycOk ? <Lock className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
              Run Now
            </Button>
            <Button
              onClick={() => {
                setEditingRule(null);
                setPreType(undefined);
                setPreDestId(undefined);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add New Rule
            </Button>
          </div>
          {!canRunNow && runNowReason ? (
            <p id="split-rules-run-now-reason" className="text-caption text-text-secondary">
              {runNowReason}
            </p>
          ) : null}
        </div>
      </div>

      {!kycOk ? (
        <AlertBanner
          tone="warning"
          title="Rules cannot execute until KYC is approved"
          description="You can create and edit Paused rules now. Activating rules and running splits remain locked until your identity verification is approved."
          action={
            <Button asChild size="sm">
              <Link href="/onboarding/kyc">Complete KYC</Link>
            </Button>
          }
        />
      ) : null}

      {shouldShowBelowHalfAutoSplitNotice({
        salaryBalanceKobo,
        expectedSalaryKobo: baseline.expectedSalaryKobo,
        confirmedAllocatedThisCycleKobo: baseline.confirmedAllocatedThisCycleKobo,
        notifications: notificationsQuery.data?.items,
      }) ? (
        <AlertBanner
          tone="info"
          title="Automatic split did not run for latest credit"
          description="This credit was below half of your expected monthly salary, so it was not split automatically. Use Run Now."
          action={
            canRunNow ? (
              <Button size="sm" onClick={() => setRunNowOpen(true)}>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run Now
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {actionError ? (
        <AlertBanner
          tone="error"
          title={actionError.title}
          description={actionError.message}
        />
      ) : null}

      <Card tint>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-label text-text-secondary">
                {baselineSource === "confirmed"
                  ? "Monthly Salary Baseline"
                  : baselineSource === "expected"
                    ? "Expected monthly salary (from your setup)"
                    : "Monthly Salary Baseline"}
              </p>
              {baselineSalaryKobo !== null ? (
                <p className="mt-1 text-kpi tabular-nums text-text-primary">
                  {formatNgn(baselineSalaryKobo)}
                </p>
              ) : (
                <div className="mt-1 space-y-1">
                  <p className="text-kpi text-text-primary">Not set</p>
                  <Link
                    href="/settings"
                    className="inline-block text-caption font-medium text-primary-text hover:underline"
                  >
                    Set expected salary
                  </Link>
                </div>
              )}
            </div>
            <div>
              <p className="text-label text-text-secondary">Estimated Total Allocated</p>
              {simulation ? (
                <p className="mt-1 text-kpi tabular-nums text-text-primary">
                  {formatNgn(simulation.totalAllocatedKobo)}
                </p>
              ) : (
                <div className="mt-1 space-y-1">
                  <p className="text-kpi tabular-nums text-text-primary">
                    {fixedActiveTotalKobo > 0 ? formatNgn(fixedActiveTotalKobo) : "—"}
                  </p>
                  <p className="text-caption text-text-secondary">
                    {fixedActiveTotalKobo > 0
                      ? "Configured fixed rules per cycle"
                      : "Set expected salary to preview allocations"}
                  </p>
                </div>
              )}
            </div>
            <div>
              <p className="text-label text-text-secondary">
                {baselineSource === "confirmed"
                  ? "Salary Account Remainder"
                  : "Projected remainder (not real funds)"}
              </p>
              {simulation ? (
                <p
                  className={cn(
                    "mt-1 text-kpi tabular-nums",
                    baselineSource === "confirmed" ? "text-status-success" : "text-text-primary",
                  )}
                >
                  {formatNgn(simulation.remainderKobo)}
                </p>
              ) : (
                <p className="mt-1 text-kpi text-text-secondary">—</p>
              )}
            </div>
            <div>
              <p className="text-label text-text-secondary">Next Expected Split Date</p>
              <p className="mt-1 text-modal-title font-semibold text-text-primary">
                {nextExpectedDate ? formatUtcDateLabel(nextExpectedDate) : "Not set"}
              </p>
              <p className="text-caption text-text-secondary">Expected only — runs after confirmed salary</p>
            </div>
          </div>

          {baselineSalaryKobo !== null && simulation && allocatedPct !== null ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-caption">
                <span className="font-medium text-text-primary">
                  Allocation Progress: {allocatedPct}% of{" "}
                  {baselineSource === "confirmed" ? "Salary" : "Expected Salary"} (Estimated, final amounts
                  calculated by the server)
                </span>
                <span className="text-text-secondary">
                  {baselineSource === "confirmed"
                    ? `${formatNgn(simulation.remainderKobo)} unallocated`
                    : `Projected remainder (not real funds): ${formatNgn(simulation.remainderKobo)}`}
                </span>
              </div>

              <div
                role="img"
                aria-label={`Salary allocation bar: ${allocatedPct}% allocated across ${simulation.items.length} active rules`}
                className="flex h-3 w-full overflow-hidden rounded-pill bg-border"
              >
                {simulation.items.map((item, idx) => {
                  const widthPct =
                    baselineSalaryKobo > 0
                      ? Math.max(1, (item.actualKobo / baselineSalaryKobo) * 100)
                      : 0;
                  return (
                    <div
                      key={item.ruleId}
                      style={{ width: `${widthPct}%` }}
                      className={SEGMENT_CLASSES[idx % SEGMENT_CLASSES.length]}
                      title={`${item.ruleName}: ${formatNgn(item.actualKobo)}`}
                    />
                  );
                })}
              </div>

              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-text-secondary">
                {simulation.items.map((item, idx) => (
                  <li key={item.ruleId} className="inline-flex items-center gap-1.5">
                    <span
                      className={cn("h-2.5 w-2.5 rounded-full", SEGMENT_CLASSES[idx % SEGMENT_CLASSES.length])}
                      aria-hidden="true"
                    />
                    <span>
                      {item.ruleName}: <strong className="text-text-primary">{formatNgn(item.actualKobo)}</strong>
                    </span>
                  </li>
                ))}
                <li className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-border" aria-hidden="true" />
                  <span>
                    {baselineSource === "confirmed"
                      ? "Salary Remainder:"
                      : "Projected remainder (not real funds):"}{" "}
                    <strong className="text-text-primary">{formatNgn(simulation.remainderKobo)}</strong>
                  </span>
                </li>
              </ul>
            </div>
          ) : (
            <div className="rounded-control border border-border bg-surface px-3.5 py-2.5 text-caption text-text-secondary">
              Salary baseline is not set yet. Percentages and projected remainder will appear after you{" "}
              <Link href="/settings" className="font-medium text-primary-text underline underline-offset-2">
                set your expected salary
              </Link>{" "}
              or receive a confirmed salary credit.
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Configured Split Rules (Instructions)</CardTitle>
            <p className="mt-0.5 text-caption text-text-secondary">
              Priority 1 runs first; equal priorities execute earlier-created first. API supports Active and Paused statuses.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Search split rules"
              placeholder="Search rule or destination"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-44 text-caption"
            />
            <div className="inline-flex rounded-control border border-border bg-background p-0.5 text-button-sm">
              {(["all", "active", "paused"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    "min-h-[28px] rounded-control px-2.5 py-1 font-medium capitalize",
                    statusFilter === st ? "bg-ink text-white" : "text-text-secondary",
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {rulesQuery.isPending ? (
            <CardSkeleton rows={4} />
          ) : rulesQuery.isError ? (
            <ErrorState error={normalizeError(rulesQuery.error)} onRetry={() => void rulesQuery.refetch()} />
          ) : displayedRules.length === 0 ? (
            <EmptyState
              title="No split rules created"
              description="Create a rule to automatically allocate incoming salary into a Wallet or Beneficiary."
              icon={<Split className="h-5 w-5" aria-hidden="true" />}
              action={
                <Button
                  onClick={() => {
                    setEditingRule(null);
                    setModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Split Rule
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-table-cell">
                  <thead className="border-b border-border text-table-header text-text-secondary">
                    <tr>
                      <th className="py-2.5 pr-3 font-medium">Priority</th>
                      <th className="py-2.5 pr-3 font-medium">Rule Name</th>
                      <th className="py-2.5 pr-3 font-medium">Destination</th>
                      <th className="py-2.5 pr-3 font-medium">Allocation</th>
                      <th className="py-2.5 pr-3 font-medium">Status</th>
                      <th className="py-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {displayedRules.map((item) => {
                      const raw = ruleMap.get(item.id);
                      const isActive = item.status === "active";
                      const operational = kycOk && accountActive;
                      return (
                        <tr key={item.id}>
                          <td className="py-3 pr-3">
                            <div className="inline-flex items-center gap-1">
                              <span className="inline-flex h-6 w-7 items-center justify-center rounded bg-background font-semibold text-text-primary">
                                {item.priority}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Raise priority for ${item.name}`}
                                disabled={item.priority <= 1 || priorityMutation.isPending}
                                onClick={() =>
                                  priorityMutation.mutate({ id: item.id, priority: item.priority - 1 })
                                }
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Lower priority for ${item.name}`}
                                disabled={item.priority >= 10 || priorityMutation.isPending}
                                onClick={() =>
                                  priorityMutation.mutate({ id: item.id, priority: item.priority + 1 })
                                }
                              >
                                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-medium text-text-primary">
                            <Link
                              href={`/split-rules/${item.id}`}
                              className="hover:text-primary-text hover:underline"
                            >
                              {item.name}
                            </Link>
                          </td>
                          <td className="py-3 pr-3 text-text-secondary">
                            {item.destinationName} ({item.destinationType})
                          </td>
                          <td className="py-3 pr-3 font-medium text-text-primary">
                            {item.method === "fixed" ? formatNgn(item.value) : `${item.value}%`}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge status={item.status} />
                              {isActive && !operational ? (
                                <StatusBadge
                                  status="action_required"
                                  labelOverride={!kycOk ? "Blocked: KYC" : "Account inactive"}
                                />
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button asChild variant="ghost" size="icon" aria-label={`View ${item.name}`}>
                                <Link href={`/split-rules/${item.id}`}>
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={isActive ? `Pause ${item.name}` : `Resume ${item.name}`}
                                disabled={!isActive && !kycOk}
                                title={
                                  !isActive && !kycOk
                                    ? "Complete KYC verification to activate rules"
                                    : undefined
                                }
                                onClick={() =>
                                  toggleStatusMutation.mutate({
                                    id: item.id,
                                    nextStatus: isActive ? "paused" : "active",
                                  })
                                }
                              >
                                {isActive ? (
                                  <Pause className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                  <Play className="h-4 w-4" aria-hidden="true" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit ${item.name}`}
                                onClick={() => {
                                  if (raw) {
                                    setEditingRule(raw);
                                    setModalOpen(true);
                                  }
                                }}
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete ${item.name}`}
                                onClick={() => raw && setDeletingRule(raw)}
                              >
                                <Trash2 className="h-4 w-4 text-status-error" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {displayedRules.map((item) => {
                  const raw = ruleMap.get(item.id);
                  const isActive = item.status === "active";
                  return (
                    <div key={item.id} className="rounded-control border border-border p-3.5 text-caption">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            href={`/split-rules/${item.id}`}
                            className="font-semibold text-text-primary hover:text-primary-text"
                          >
                            #{item.priority} · {item.name}
                          </Link>
                          <p className="text-text-secondary">
                            {item.destinationName} ·{" "}
                            {item.method === "fixed" ? formatNgn(item.value) : `${item.value}%`}
                          </p>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="mt-3 flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!isActive && !kycOk}
                          onClick={() =>
                            toggleStatusMutation.mutate({
                              id: item.id,
                              nextStatus: isActive ? "paused" : "active",
                            })
                          }
                        >
                          {isActive ? "Pause" : "Activate"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (raw) {
                              setEditingRule(raw);
                              setModalOpen(true);
                            }
                          }}
                        >
                          Edit
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Split Execution History</CardTitle>
        </CardHeader>
        <CardContent>
          {runsQuery.isPending ? (
            <CardSkeleton rows={3} />
          ) : runsQuery.isError ? (
            <ErrorState error={normalizeError(runsQuery.error)} onRetry={() => void runsQuery.refetch()} />
          ) : (runsQuery.data?.items ?? []).length === 0 ? (
            <EmptyState
              title="No split executions yet"
              description="Automatic splits on salary arrival and manual Run Now executions will appear here."
            />
          ) : (
            <div className="divide-y divide-border text-table-cell">
              {runsQuery.data!.items.map((run) => {
                const triggerLabel = formatSplitRunTrigger(run.trigger);
                const mappedStatus = mapSplitRunStatus(run.status);
                const metrics = deriveSplitRunMetrics(run);
                return (
                  <Link
                    key={run.id}
                    href={`/split-runs/${run.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-background/70"
                  >
                    <div>
                      <p className="font-semibold text-text-primary">{triggerLabel}</p>
                      <p className="text-text-secondary">
                        {formatLocalDateTimeLabel(run.createdAt)} · Salary used:{" "}
                        <MoneyAmount kobo={metrics.salaryUsedKobo} />
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-right">
                      <span className="text-text-secondary">
                        Wallets: <strong className="text-primary-text"><MoneyAmount kobo={metrics.toWalletsKobo} /></strong> · Beneficiaries:{" "}
                        <strong className="text-text-primary"><MoneyAmount kobo={metrics.toBeneficiariesKobo} /></strong>
                        {metrics.feesKobo !== null && metrics.feesKobo > 0 ? (
                          <>
                            {" "}· Fees: <strong className="text-text-primary"><MoneyAmount kobo={metrics.feesKobo} /></strong>
                          </>
                        ) : null}
                        {" "}· Remaining:{" "}
                        <strong
                          className={
                            metrics.remainingKobo !== null && metrics.remainingKobo > 0
                              ? "text-status-success"
                              : "text-text-primary"
                          }
                        >
                          <MoneyAmount kobo={metrics.remainingKobo} />
                        </strong>
                      </span>
                      <StatusBadge status={mappedStatus.status} labelOverride={mappedStatus.label} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <SplitRuleModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        rule={editingRule}
        preselectedType={preType}
        preselectedDestinationId={preDestId}
        kycApproved={kycOk}
      />

      <RunNowModal
        open={runNowOpen}
        onOpenChange={setRunNowOpen}
        availableBalanceKobo={salaryBalanceKobo}
        rules={activeRules.map((r) => ({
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

      <Dialog open={Boolean(deletingRule)} onOpenChange={(o) => !o && setDeletingRule(null)}>
        <DialogContent
          title="Delete Split Rule?"
          description="Deleting this rule prevents future allocations to this destination. Historical split executions and transactions are preserved."
          className="max-w-sm"
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeletingRule(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              loadingText="Deleting…"
              onClick={() => deletingRule && deleteMutation.mutate(deletingRule.id)}
            >
              Delete Rule
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function SplitRulesPage() {
  return (
    <React.Suspense fallback={<CardSkeleton rows={5} />}>
      <SplitRulesContent />
    </React.Suspense>
  );
}
