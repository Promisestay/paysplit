"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Search } from "lucide-react";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SlowLoadingSlot } from "@/components/ui/skeleton";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useTransactions } from "@/lib/api/hooks";
import {
  formatCategory,
  formatDestination,
  formatTransactionType,
  getDestinationHref,
} from "@/lib/api/formatters";
import { TransactionSchema } from "@/lib/api/schemas/common";
import { formatNgn } from "@/lib/money/kobo";
import { formatUtcDateLabel } from "@/lib/money/dates";
import { cn } from "@/lib/utils/cn";

type TxItem = z.infer<typeof TransactionSchema>;

export function RecentActivityCard({
  onSelectTx,
}: {
  onSelectTx: (tx: TxItem) => void;
}) {
  const [activityTab, setActivityTab] = React.useState<"all" | "wallet" | "beneficiary">("all");
  const [activitySearch, setActivitySearch] = React.useState("");

  const txQuery = useTransactions({
    page: 1,
    limit: 5,
    type: activityTab,
    search: activitySearch || undefined,
  });

  const txItems = txQuery.data?.items ?? [];
  const txTotal = txQuery.data?.meta?.total ?? txItems.length;

  return (
    <Card className="min-w-0 overflow-hidden border-border/90 shadow-none">
      <CardHeader className="flex-col items-start gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-body font-medium text-text-primary">
          Recent Activity &amp; Splits
        </CardTitle>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-secondary"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search recent activity"
              placeholder="Search"
              value={activitySearch}
              onChange={(e) => setActivitySearch(e.target.value)}
              className="h-8 w-full min-w-[120px] rounded-control border border-border bg-surface pl-8 pr-2.5 text-caption text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text sm:w-36"
            />
          </div>
          <div className="inline-flex max-w-full flex-wrap rounded-control border border-border bg-background p-0.5 text-button-sm">
            {(
              [
                { id: "all", label: "All Transactions" },
                { id: "wallet", label: "Wallets" },
                { id: "beneficiary", label: "Beneficiaries" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivityTab(tab.id)}
                className={cn(
                  "min-h-[28px] rounded-control px-2.5 py-1 font-medium transition-colors",
                  activityTab === tab.id
                    ? "border border-border bg-surface text-text-primary shadow-card"
                    : "text-text-secondary hover:text-text-primary",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        {txQuery.isError ? (
          <ErrorState
            error={normalizeError(txQuery.error)}
            onRetry={() => void txQuery.refetch()}
          />
        ) : (
          <div className="space-y-3">
            <div className="relative w-full max-w-full overflow-x-auto rounded-control border border-border">
              <table className="w-full text-left">
                <thead className="border-b border-border bg-background/60 text-table-header text-text-secondary">
                  <tr>
                    <th className="px-2.5 py-2.5 xl:px-4">Destination / Rule</th>
                    <th className="hidden px-2.5 py-2.5 md:table-cell xl:px-4">Category</th>
                    <th className="hidden px-2.5 py-2.5 sm:table-cell xl:px-4">Date</th>
                    <th className="px-2.5 py-2.5 xl:px-4">Status</th>
                    <th className="px-2.5 py-2.5 xl:px-4">Amount</th>
                    <th className="relative w-8 px-1.5 py-2.5 xl:px-2">
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-table-cell">
                  {txQuery.isPending ? (
                    <tr>
                      <td colSpan={6} aria-busy="true" className="space-y-2 p-4">
                        <SlowLoadingSlot isPending={txQuery.isPending} />
                        <Skeleton className="h-24 w-full rounded-control" />
                      </td>
                    </tr>
                  ) : txItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center">
                        <p className="text-body font-medium text-text-primary">No activity yet</p>
                        <p className="mt-1 text-caption text-text-secondary">
                          Activities will be displayed here.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    txItems.map((tx) => {
                      const amount = tx.signedAmount ?? tx.amount ?? 0;
                      const isWallet = (tx.type ?? "").toLowerCase().includes("wallet");
                      const destLabel = formatDestination(
                        tx.destination,
                        tx.destinationName,
                        tx.title ?? tx.description ?? tx.reference ?? "Transaction",
                      );
                      const destHref = getDestinationHref(tx.destination);
                      const catLabel = formatCategory(
                        tx.category,
                        tx.categoryName,
                        tx.type ? formatTransactionType(tx.type) : "General",
                      );

                      return (
                        <tr
                          key={tx.id}
                          className="cursor-pointer transition-colors hover:bg-background/70"
                          onClick={() => onSelectTx(tx)}
                        >
                          <td className="px-2.5 py-2.5 xl:px-4">
                            <div className="flex max-w-[160px] items-center gap-2 sm:max-w-[180px] xl:max-w-[230px]">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-primary-tint text-primary-text"
                                aria-hidden="true"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                {destHref ? (
                                  <Link
                                    href={destHref}
                                    onClick={(e) => e.stopPropagation()}
                                    className="block truncate font-medium text-primary-text hover:underline"
                                  >
                                    {destLabel}
                                  </Link>
                                ) : (
                                  <span className="block truncate font-medium text-text-primary">
                                    {destLabel}
                                  </span>
                                )}
                                {tx.title && tx.title !== destLabel ? (
                                  <span className="block truncate text-caption text-text-secondary">
                                    {tx.title}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="hidden px-2.5 py-2.5 md:table-cell xl:px-4">
                            <span className="inline-flex whitespace-nowrap rounded-control border border-border bg-background px-2 py-0.5 text-badge text-text-secondary">
                              {catLabel}
                            </span>
                          </td>
                          <td className="hidden whitespace-nowrap px-2.5 py-2.5 text-text-secondary sm:table-cell xl:px-4">
                            {tx.createdAt ? formatUtcDateLabel(new Date(tx.createdAt)) : "—"}
                          </td>
                          <td className="px-2.5 py-2.5 xl:px-4">
                            <StatusBadge status={tx.status} />
                          </td>
                          <td
                            className={cn(
                              "whitespace-nowrap px-2.5 py-2.5 font-medium tabular-nums xl:px-4",
                              amount > 0
                                ? "text-status-success"
                                : isWallet
                                  ? "text-primary-text"
                                  : "text-status-error",
                            )}
                          >
                            {formatNgn(amount, { signed: true, forceDecimals: true })}
                          </td>
                          <td className="px-1.5 py-2.5 text-right xl:px-2">
                            <button
                              type="button"
                              aria-label={`View transaction ${tx.reference ?? destLabel}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTx(tx);
                              }}
                              className="inline-flex h-7 w-7 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary hover:bg-background hover:text-text-primary"
                            >
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {txItems.length > 0 ? (
              <div className="flex items-center justify-between pt-1 text-caption">
                <span className="text-text-secondary">
                  Showing {txItems.length} of {txTotal} activity entries
                </span>
                <Link
                  href="/transactions"
                  className="inline-flex items-center gap-1 text-button-sm text-primary-text hover:underline"
                >
                  View Full Ledger
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
