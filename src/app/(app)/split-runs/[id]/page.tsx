"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { MoneyAmount } from "@/components/ui/money-amount";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useSplitRules, useSplitRunDetail } from "@/lib/api/hooks";
import {
  formatCategory,
  formatDestination,
  formatDestinationTypeBadge,
  formatSplitRunTrigger,
  getDestinationHref,
} from "@/lib/api/formatters";
import {
  deriveSplitRunMetrics,
  findSplitRuleForDestination,
  mapSplitRunStatus,
  orderSplitRunTransactions,
} from "@/lib/api/split-run-helpers";
import { formatLocalDateTimeLabel } from "@/lib/money/dates";
import { cn } from "@/lib/utils/cn";

export default function SplitRunDetailPage() {
  const params = useParams<{ id: string }>();
  const runQuery = useSplitRunDetail(params.id);
  const rulesQuery = useSplitRules({ page: 1, limit: 100 });
  const [selectedTxId, setSelectedTxId] = React.useState<string | null>(null);

  if (runQuery.isPending) {
    return <CardSkeleton rows={5} />;
  }

  if (runQuery.isError) {
    return <ErrorState error={normalizeError(runQuery.error)} onRetry={() => void runQuery.refetch()} />;
  }

  const run = runQuery.data;
  if (!run) {
    return (
      <EmptyState
        title="Split execution not found"
        description="This execution record could not be located."
        action={
          <Button asChild>
            <Link href="/split-rules">Back to Split Rules</Link>
          </Button>
        }
      />
    );
  }

  const triggerLabel = formatSplitRunTrigger(run.trigger);
  const mappedStatus = mapSplitRunStatus(run.status);
  const metrics = deriveSplitRunMetrics(run);
  const showFeesCard = metrics.feesKobo !== null && metrics.feesKobo > 0;
  const rulesList = rulesQuery.data?.items ?? [];
  const orderedTransactions = orderSplitRunTransactions(run.transactions);
  const skippedRows = run.skipped ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-page-title text-text-primary">{triggerLabel}</h1>
            <StatusBadge status={mappedStatus.status} labelOverride={mappedStatus.label} />
          </div>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            /{" "}
            <Link href="/split-rules" className="text-primary-text underline underline-offset-2">
              Split Rules
            </Link>{" "}
            / <span>Execution Detail</span>
          </nav>
          <p className="mt-0.5 text-caption text-text-secondary">
            Started {formatLocalDateTimeLabel(run.createdAt)}
            {run.completedAt ? ` · Completed ${formatLocalDateTimeLabel(run.completedAt)}` : ""}
          </p>
        </div>
      </div>

      <div
        className={cn(
          "grid gap-4 sm:grid-cols-2",
          showFeesCard ? "lg:grid-cols-5" : "lg:grid-cols-4",
        )}
      >
        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Salary Used</p>
            <p className="mt-1 text-kpi tabular-nums text-text-primary">
              <MoneyAmount kobo={metrics.salaryUsedKobo} />
            </p>
            <p className="mt-1 text-caption text-text-secondary">
              Funds at start: <MoneyAmount kobo={metrics.baseAmountKobo} className="font-medium text-text-primary" />
            </p>
          </CardContent>
        </Card>

        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Total to Wallets</p>
            <p
              className={cn(
                "mt-1 text-kpi tabular-nums",
                metrics.toWalletsKobo !== null && metrics.toWalletsKobo > 0
                  ? "text-primary-text"
                  : "text-text-primary",
              )}
            >
              <MoneyAmount kobo={metrics.toWalletsKobo} />
            </p>
          </CardContent>
        </Card>

        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Total to Beneficiaries</p>
            <p className="mt-1 text-kpi tabular-nums text-text-primary">
              <MoneyAmount kobo={metrics.toBeneficiariesKobo} />
            </p>
          </CardContent>
        </Card>

        {showFeesCard ? (
          <Card tint>
            <CardContent className="p-5">
              <p className="text-label text-text-secondary">Fees</p>
              <p className="mt-1 text-kpi tabular-nums text-text-primary">
                <MoneyAmount kobo={metrics.feesKobo} />
              </p>
            </CardContent>
          </Card>
        ) : null}

        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Remaining in Salary Account</p>
            <p
              className={cn(
                "mt-1 text-kpi tabular-nums",
                metrics.remainingKobo !== null && metrics.remainingKobo > 0
                  ? "text-status-success"
                  : "text-text-primary",
              )}
            >
              <MoneyAmount kobo={metrics.remainingKobo} />
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transactions Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          {orderedTransactions.length === 0 ? (
            <EmptyState
              title="No transactions recorded"
              description="No individual transfers or allocations were created in this run."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-table-cell">
                <thead className="border-b border-border text-table-header text-text-secondary">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Priority</th>
                    <th className="py-2.5 pr-3 font-medium">Rule</th>
                    <th className="py-2.5 pr-3 font-medium">Destination</th>
                    <th className="py-2.5 pr-3 font-medium">Category</th>
                    <th className="py-2.5 pr-3 font-medium">Amount</th>
                    <th className="py-2.5 pr-3 font-medium">Fee</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orderedTransactions.map((tx) => {
                    const matchedRule = findSplitRuleForDestination(tx.destination, rulesList);
                    const destLabel = formatDestination(tx.destination, tx.destinationName, tx.title ?? "—");
                    const destHref = getDestinationHref(tx.destination);
                    const destBadge = formatDestinationTypeBadge(tx.destination);
                    const catLabel = formatCategory(tx.category, tx.categoryName, "—");

                    return (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap py-3 pr-3 font-medium text-text-primary">
                          {matchedRule ? `#${matchedRule.priority}` : "—"}
                        </td>
                        <td className="py-3 pr-3">
                          {matchedRule ? (
                            <Link
                              href={`/split-rules/${matchedRule.id}`}
                              className="font-medium text-primary-text hover:underline"
                            >
                              {matchedRule.name}
                            </Link>
                          ) : (
                            <span className="text-text-secondary">Rule no longer exists</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {destHref ? (
                              <Link href={destHref} className="font-medium text-primary-text hover:underline">
                                {destLabel}
                              </Link>
                            ) : (
                              <span className="font-medium text-text-primary">{destLabel}</span>
                            )}
                            {destBadge ? (
                              <span className="inline-flex rounded-pill border border-border bg-background px-2 py-0.5 text-badge text-text-secondary">
                                {destBadge}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-text-secondary">{catLabel}</td>
                        <td className="whitespace-nowrap py-3 pr-3 font-semibold tabular-nums text-text-primary">
                          <MoneyAmount kobo={tx.amount} />
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 tabular-nums text-text-secondary">
                          <MoneyAmount kobo={tx.fee} />
                        </td>
                        <td className="py-3 pr-3">
                          <StatusBadge status={tx.status} />
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedTxId(tx.id)}
                          >
                            View Receipt
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {skippedRows.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Skipped Rules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {skippedRows.map((item, idx) => {
              const label =
                item.ruleName ??
                item.name ??
                formatDestination(item.destination, item.destinationName, "Skipped rule");
              const reason = item.reason ?? item.skipReason ?? "Skipped due to insufficient funds";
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
                  className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-amber-200 bg-status-warningBg/50 p-3.5 text-table-cell"
                >
                  <div>
                    <p className="font-semibold text-text-primary">{label}</p>
                    <p className="mt-0.5 text-caption text-text-secondary">{reason}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-caption text-text-secondary">
                    {requested !== null ? (
                      <span>
                        Requested: <strong className="text-text-primary"><MoneyAmount kobo={requested} /></strong>
                      </span>
                    ) : null}
                    {available !== null ? (
                      <span>
                        Available: <strong className="text-text-primary"><MoneyAmount kobo={available} /></strong>
                      </span>
                    ) : null}
                    <StatusBadge status="skipped" />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <TransactionDetailModal
        transactionId={selectedTxId}
        open={Boolean(selectedTxId)}
        onOpenChange={(o) => !o && setSelectedTxId(null)}
      />
    </div>
  );
}
