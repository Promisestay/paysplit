"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Play } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { AlertBanner } from "@/components/ui/alert-banner";
import { MoneyAmount } from "@/components/ui/money-amount";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useSplitRules } from "@/lib/api/hooks";
import {
  formatDestination,
  formatDestinationTypeBadge,
  formatSplitRunTrigger,
} from "@/lib/api/formatters";
import {
  deriveSplitRunMetrics,
  findSplitRuleForDestination,
  mapSplitRunStatus,
  orderSplitRunTransactions,
  unwrapSplitRun,
  type SplitRunData,
} from "@/lib/api/split-run-helpers";
import { formatNgn } from "@/lib/money/kobo";
import { simulateSplitExecution, type SplitRuleInput } from "@/lib/money/split-engine";
import { cn } from "@/lib/utils/cn";

export function RunNowModal({
  open,
  onOpenChange,
  availableBalanceKobo,
  rules,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableBalanceKobo: number;
  rules: SplitRuleInput[];
}) {
  const queryClient = useQueryClient();
  const rulesQuery = useSplitRules({ page: 1, limit: 100 });
  const [idempotencyKey, setIdempotencyKey] = React.useState("");
  const [runResult, setRunResult] = React.useState<SplitRunData | null>(null);
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  React.useEffect(() => {
    if (open) {
      setIdempotencyKey(crypto.randomUUID());
      setRunResult(null);
      setServerError(null);
    }
  }, [open]);

  const simulation = React.useMemo(
    () =>
      simulateSplitExecution({
        rules,
        originalSalaryKobo: availableBalanceKobo,
        availableFundsKobo: availableBalanceKobo,
      }),
    [rules, availableBalanceKobo],
  );

  const runMutation = useMutation({
    mutationFn: async () => {
      const raw = await apiRequest<unknown>("/split-runs", {
        method: "POST",
        idempotencyKey,
      });
      return unwrapSplitRun(raw);
    },
    onSuccess: (res) => {
      setRunResult(res);
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.salaryAccount });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
      void queryClient.invalidateQueries({ queryKey: ["split-runs"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
    },
    onError: (err) => setServerError(normalizeError(err)),
  });

  const metrics = runResult ? deriveSplitRunMetrics(runResult) : null;
  const mappedStatus = runResult ? mapSplitRunStatus(runResult.status) : null;
  const orderedTransactions = runResult ? orderSplitRunTransactions(runResult.transactions) : [];
  const skippedItems = runResult?.skipped ?? [];
  const fullRules = rulesQuery.data?.items ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={runResult ? `${formatSplitRunTrigger(runResult.trigger)} Outcome` : "Review Manual Run Now"}
        description={
          runResult
            ? "Authoritative execution result recorded on your ledger."
            : "Preview your active rules against currently available unallocated salary funds."
        }
        className="max-w-2xl"
      >
        {serverError ? (
          <AlertBanner
            tone="error"
            title={serverError.title}
            description={`${serverError.message}${serverError.nextAction ? ` ${serverError.nextAction}` : ""}`}
            className="mb-4"
          />
        ) : null}

        {!runResult || !metrics || !mappedStatus ? (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-card border border-border bg-background p-4 sm:grid-cols-3">
              <div>
                <p className="text-caption text-text-secondary">Available Salary Funds</p>
                <p className="text-body-lg font-semibold tabular-nums text-text-primary">
                  {formatNgn(availableBalanceKobo)}
                </p>
              </div>
              <div>
                <p className="text-caption text-text-secondary">Estimated Allocation</p>
                <p className="text-body-lg font-semibold tabular-nums text-primary-text">
                  {formatNgn(simulation.totalAllocatedKobo)}
                </p>
              </div>
              <div>
                <p className="text-caption text-text-secondary">Estimated Remainder</p>
                <p
                  className={cn(
                    "text-body-lg font-semibold tabular-nums",
                    simulation.remainderKobo > 0 ? "text-status-success" : "text-text-primary",
                  )}
                >
                  {formatNgn(simulation.remainderKobo)}
                </p>
              </div>
            </div>

            <p className="text-label text-text-secondary">
              Estimated, final amounts calculated by the server. Rules execute in priority order (1 before 10).
            </p>

            {simulation.items.length === 0 ? (
              <AlertBanner
                tone="warning"
                title="No active split rules"
                description="Activate at least one split rule before running a split."
              />
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-card border border-border">
                <table className="w-full text-left text-table-cell">
                  <thead className="border-b border-border bg-background text-table-header text-text-secondary">
                    <tr>
                      <th className="px-3 py-2 font-medium">Priority</th>
                      <th className="px-3 py-2 font-medium">Rule / Destination</th>
                      <th className="px-3 py-2 font-medium">Requested</th>
                      <th className="px-3 py-2 font-medium">Estimated Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {simulation.items.map((item) => (
                      <tr key={item.ruleId}>
                        <td className="px-3 py-2 font-medium">#{item.priority}</td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-text-primary">{item.ruleName}</p>
                          <p className="text-text-secondary">{item.destinationName}</p>
                        </td>
                        <td className="px-3 py-2 font-medium">{formatNgn(item.requestedKobo)}</td>
                        <td className="px-3 py-2">
                          {item.status === "allocated" ? (
                            <span className="inline-flex items-center gap-1 font-medium text-status-success">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {formatNgn(item.actualKobo)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-status-warning">
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                              {item.skipReason} (avail: {formatNgn(item.availableBeforeKobo)})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                disabled={simulation.items.length === 0 || availableBalanceKobo <= 0}
                loading={runMutation.isPending}
                loadingText="Running split…"
                onClick={() => runMutation.mutate()}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Confirm &amp; Run Split
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-card border border-border bg-background p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-caption text-text-secondary">
                    {formatSplitRunTrigger(runResult.trigger)} · Funds at start:{" "}
                    <MoneyAmount kobo={metrics.baseAmountKobo} className="font-medium text-text-primary" />
                  </p>
                  <p className="mt-0.5 text-card-title font-semibold tabular-nums text-text-primary">
                    Remaining in Salary Account:{" "}
                    <MoneyAmount
                      kobo={metrics.remainingKobo}
                      className={
                        metrics.remainingKobo !== null && metrics.remainingKobo > 0
                          ? "text-status-success"
                          : "text-text-primary"
                      }
                    />
                  </p>
                </div>
                <StatusBadge status={mappedStatus.status} labelOverride={mappedStatus.label} />
              </div>

              <div className="mt-3 grid gap-2 border-t border-border pt-3 text-caption sm:grid-cols-3">
                <div>
                  <span className="text-text-secondary">Salary Used: </span>
                  <strong className="tabular-nums text-text-primary">
                    <MoneyAmount kobo={metrics.salaryUsedKobo} />
                  </strong>
                </div>
                <div>
                  <span className="text-text-secondary">To Wallets: </span>
                  <strong className="tabular-nums text-primary-text">
                    <MoneyAmount kobo={metrics.toWalletsKobo} />
                  </strong>
                </div>
                <div>
                  <span className="text-text-secondary">To Beneficiaries: </span>
                  <strong className="tabular-nums text-text-primary">
                    <MoneyAmount kobo={metrics.toBeneficiariesKobo} />
                  </strong>
                </div>
                {metrics.feesKobo !== null && metrics.feesKobo > 0 ? (
                  <div>
                    <span className="text-text-secondary">Fees: </span>
                    <strong className="tabular-nums text-text-primary">
                      <MoneyAmount kobo={metrics.feesKobo} />
                    </strong>
                  </div>
                ) : null}
              </div>
            </div>

            {orderedTransactions.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-table-header font-semibold uppercase tracking-wide text-text-secondary">
                  Allocations
                </h3>
                {orderedTransactions.map((tx) => {
                  const matchedRule = findSplitRuleForDestination(tx.destination, fullRules);
                  const destLabel = formatDestination(tx.destination, tx.destinationName, tx.title ?? "—");
                  const destBadge = formatDestinationTypeBadge(tx.destination);
                  return (
                    <div
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border p-3 text-caption"
                    >
                      <div>
                        <p className="font-medium text-text-primary">
                          {matchedRule ? `#${matchedRule.priority} · ${matchedRule.name}` : destLabel}
                        </p>
                        <p className="text-text-secondary">
                          {destLabel}
                          {destBadge ? ` (${destBadge})` : ""}
                          {typeof tx.fee === "number" && tx.fee > 0 ? ` · Fee: ${formatNgn(tx.fee)}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={tx.status} />
                        <span className="font-semibold tabular-nums text-text-primary">
                          <MoneyAmount kobo={tx.amount} />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {skippedItems.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-table-header font-semibold uppercase tracking-wide text-status-warning">
                  Skipped Rules
                </h3>
                {skippedItems.map((item, idx) => {
                  const label =
                    item.ruleName ??
                    item.name ??
                    formatDestination(item.destination, item.destinationName, "Skipped rule");
                  const reason = item.reason ?? item.skipReason ?? "Skipped";
                  const requested =
                    typeof item.requestedAmount === "number"
                      ? item.requestedAmount
                      : typeof item.amount === "number"
                        ? item.amount
                        : null;
                  const available =
                    typeof item.availableAmount === "number" ? item.availableAmount : null;
                  return (
                    <div
                      key={String(item.ruleId ?? item.splitRuleId ?? item.id ?? idx)}
                      className="rounded-control border border-amber-200 bg-status-warningBg/50 p-3 text-caption"
                    >
                      <p className="font-medium text-text-primary">
                        {label} — {reason}
                      </p>
                      {requested !== null || available !== null ? (
                        <p className="text-text-secondary">
                          {requested !== null ? (
                            <>
                              Requested <MoneyAmount kobo={requested} />
                            </>
                          ) : null}
                          {requested !== null && available !== null ? ", " : null}
                          {available !== null ? (
                            <>
                              Available <MoneyAmount kobo={available} />
                            </>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              {runResult.id ? (
                <Button asChild variant="outline">
                  <Link href={`/split-runs/${runResult.id}`} onClick={() => onOpenChange(false)}>
                    View Full Execution Detail
                  </Link>
                </Button>
              ) : null}
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
