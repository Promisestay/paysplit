"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Download, FileSpreadsheet, FileText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { AlertBanner } from "@/components/ui/alert-banner";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useBeneficiaries, useTransactions, useWallets } from "@/lib/api/hooks";
import {
  formatCategory,
  formatDestination,
  formatTransactionType,
  getDestinationHref,
} from "@/lib/api/formatters";
import { formatNgn } from "@/lib/money/kobo";
import { downloadCsvStatement, downloadPdfStatement } from "@/lib/export/statements";
import { cn } from "@/lib/utils/cn";
import { TransactionSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type TxItem = z.infer<typeof TransactionSchema>;

function TransactionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const typeParam = searchParams.get("type") ?? "all";
  const statusParam = searchParams.get("status") ?? "all_statuses";
  const destParam = searchParams.get("destination") ?? "";
  const fromParam = searchParams.get("from") ?? "";
  const toParam = searchParams.get("to") ?? "";
  const searchParam = searchParams.get("search") ?? "";
  const pageParam = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = React.useState(searchParam);
  const [selectedTx, setSelectedTx] = React.useState<TxItem | null>(null);
  const [exportingCsv, setExportingCsv] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [exportError, setExportError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  const transactionIdParam = searchParams.get("transactionId");
  const [openedParamTxId, setOpenedParamTxId] = React.useState<string | null>(null);

  const walletsQuery = useWallets();
  const beneficiariesQuery = useBeneficiaries({ limit: 100 });

  const updateUrlParams = React.useCallback(
    (updates: Record<string, string | undefined>) => {
      const sp = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (!v || v === "all_statuses" || (k === "type" && v === "all") || (k === "page" && v === "1")) {
          sp.delete(k);
        } else {
          sp.set(k, v);
        }
      });
      const qs = sp.toString();
      router.replace(qs ? `/transactions?${qs}` : "/transactions");
    },
    [router, searchParams],
  );

  const apiType =
    typeParam === "wallet_to_salary"
      ? "wallet"
      : (["all", "wallet", "beneficiary", "salary"].includes(typeParam) ? typeParam : "all");
  const apiDirection = typeParam === "wallet_to_salary" ? "in" : undefined;

  const queryFilters = {
    page: pageParam,
    limit: 10,
    type: apiType,
    direction: apiDirection,
    status: statusParam !== "all_statuses" && statusParam !== "retrying" ? statusParam : undefined,
    search: (searchParam || destParam) || undefined,
    from: fromParam || undefined,
    to: toParam || undefined,
  };

  const txQuery = useTransactions(queryFilters);

  const items = React.useMemo(() => {
    const raw = txQuery.data?.items ?? [];
    if (statusParam === "retrying") {
      return raw.filter((tx) => tx.status.toLowerCase() === "retrying");
    }
    return raw;
  }, [txQuery.data?.items, statusParam]);

  const meta = txQuery.data?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 1 };

  const handleExportCsv = async () => {
    setExportError(null);
    setExportingCsv(true);
    try {
      await downloadCsvStatement({
        type: apiType,
        direction: apiDirection,
        status: queryFilters.status,
        search: queryFilters.search,
        from: queryFilters.from,
        to: queryFilters.to,
      });
    } catch (err) {
      setExportError(normalizeError(err));
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportPdf = async () => {
    setExportError(null);
    setExportingPdf(true);
    try {
      const periodLabel =
        fromParam || toParam
          ? `${fromParam || "Start"} to ${toParam || "Today"}`
          : "Current filtered ledger";
      await downloadPdfStatement(items, periodLabel);
    } catch (err) {
      setExportError(normalizeError(err));
    } finally {
      setExportingPdf(false);
    }
  };

  const destinationOptions = React.useMemo(() => {
    const opts: Array<{ label: string; value: string }> = [];
    for (const w of walletsQuery.data ?? []) {
      opts.push({ label: `Wallet: ${w.name}`, value: w.name });
    }
    for (const b of beneficiariesQuery.data?.items ?? []) {
      const name = b.accountName ?? b.name ?? b.bankName ?? b.id;
      opts.push({ label: `Beneficiary: ${name}`, value: name });
    }
    return opts;
  }, [walletsQuery.data, beneficiariesQuery.data?.items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-text-primary">Transactions</h1>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            / <span>Transactions</span>
          </nav>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={exportingPdf}
            loadingText="Exporting PDF…"
            disabled={items.length === 0}
            onClick={() => void handleExportPdf()}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Export PDF
          </Button>
          <Button
            size="sm"
            loading={exportingCsv}
            loadingText="Exporting CSV…"
            onClick={() => void handleExportCsv()}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Export Statement CSV
          </Button>
        </div>
      </div>

      {exportError ? (
        <AlertBanner tone="error" title={exportError.title} description={exportError.message} />
      ) : null}

      <Card>
        <CardHeader className="flex-col items-stretch gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Transaction &amp; Splits History</CardTitle>
            <div className="inline-flex flex-wrap rounded-control border border-border bg-background p-0.5 text-button-sm">
              {([
                ["all", "All"],
                ["salary", "Salary Received"],
                ["wallet", "Wallet"],
                ["beneficiary", "Beneficiary"],
                ["wallet_to_salary", "Wallet to Salary"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateUrlParams({ type: key, page: "1" })}
                  className={cn(
                    "min-h-[28px] rounded-control px-2.5 py-1 font-medium",
                    typeParam === key ? "bg-ink text-white" : "text-text-secondary hover:text-text-primary",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateUrlParams({ search: searchInput.trim() || undefined, page: "1" });
              }}
              className="flex items-center gap-2 lg:col-span-2"
            >
              <Input
                aria-label="Search by reference or description"
                placeholder="Search reference or description..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="text-caption"
              />
              <Button
                type="submit"
                variant="outline"
                size="icon"
                aria-label="Run transaction search"
                className="h-10 w-10 shrink-0"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>

            <Select
              value={statusParam}
              onValueChange={(v) => updateUrlParams({ status: v, page: "1" })}
            >
              <SelectTrigger aria-label="Filter by status" className="text-caption">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all_statuses">All statuses</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="retrying">Retrying</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="reversed">Reversed</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={destParam || "__all__"}
              onValueChange={(v) =>
                updateUrlParams({ destination: v === "__all__" ? undefined : v, page: "1" })
              }
            >
              <SelectTrigger aria-label="Filter by Wallet or Beneficiary" className="text-caption">
                <SelectValue placeholder="All destinations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All destinations</SelectItem>
                {destinationOptions.map((opt) => (
                  <SelectItem key={opt.label} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-2">
              <Input
                type="date"
                aria-label="From date"
                value={fromParam}
                onChange={(e) => updateUrlParams({ from: e.target.value || undefined, page: "1" })}
                className="text-caption"
              />
              <Input
                type="date"
                aria-label="To date"
                value={toParam}
                onChange={(e) => updateUrlParams({ to: e.target.value || undefined, page: "1" })}
                className="text-caption"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {txQuery.isPending ? (
            <CardSkeleton rows={5} />
          ) : txQuery.isError ? (
            <ErrorState error={normalizeError(txQuery.error)} onRetry={() => void txQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title="No transactions available"
              description="No transactions matched your current filters. Salary receipts, Wallet allocations, Beneficiary transfers, and reversals appear here."
              action={
                typeParam !== "all" || statusParam !== "all_statuses" || searchParam || fromParam || toParam || destParam ? (
                  <Button variant="outline" size="sm" onClick={() => router.replace("/transactions")}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-table-cell">
                  <thead className="border-b border-border text-table-header text-text-secondary">
                    <tr>
                      <th className="py-2.5 pr-3 font-medium">Reference</th>
                      <th className="py-2.5 pr-3 font-medium">Destination / Description</th>
                      <th className="py-2.5 pr-3 font-medium">Category</th>
                      <th className="py-2.5 pr-3 font-medium">Date</th>
                      <th className="py-2.5 pr-3 font-medium">Status</th>
                      <th className="py-2.5 pr-3 text-right font-medium">Amount</th>
                      <th className="py-2.5 text-right font-medium">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((tx) => {
                      const amt = tx.signedAmount ?? tx.amount ?? 0;
                      const isWallet = (tx.type ?? "").toLowerCase().includes("wallet");
                      const catLabel = formatCategory(
                        tx.category,
                        tx.categoryName,
                        tx.type ? formatTransactionType(tx.type) : "—",
                      );
                      const destLabel = formatDestination(
                        tx.destination,
                        tx.destinationName,
                        tx.title ?? tx.description ?? "—",
                      );
                      const destHref = getDestinationHref(tx.destination);
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setSelectedTx(tx)}
                          className="cursor-pointer hover:bg-background/80"
                        >
                          <td className="py-3 pr-3 tabular-nums text-text-secondary">
                            {tx.reference ?? tx.id.slice(0, 12)}
                          </td>
                          <td className="py-3 pr-3 font-medium text-text-primary">
                            {destHref ? (
                              <Link
                                href={destHref}
                                onClick={(e) => e.stopPropagation()}
                                className="text-primary-text hover:underline"
                              >
                                {destLabel}
                              </Link>
                            ) : (
                              <span>{destLabel}</span>
                            )}
                            {tx.title && tx.title !== destLabel ? (
                              <p className="text-caption font-normal text-text-secondary">
                                {tx.title}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 pr-3">
                            <span className="rounded-pill border border-border bg-background px-2 py-0.5 text-badge">
                              {catLabel}
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-text-secondary">
                            {tx.createdAt ? new Date(tx.createdAt).toLocaleString("en-NG") : "—"}
                          </td>
                          <td className="py-3 pr-3">
                            <StatusBadge status={tx.status} />
                          </td>
                          <td
                            className={cn(
                              "py-3 pr-3 text-right font-semibold tabular-nums",
                              amt > 0
                                ? "text-status-success"
                                : isWallet
                                  ? "text-primary-text"
                                  : "text-status-error",
                            )}
                          >
                            {formatNgn(amt, { signed: true, forceDecimals: true })}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              aria-label={`Inspect transaction ${tx.reference ?? tx.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTx(tx);
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-text-secondary hover:text-text-primary"
                            >
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {items.map((tx) => {
                  const amt = tx.signedAmount ?? tx.amount ?? 0;
                  const isWallet = (tx.type ?? "").toLowerCase().includes("wallet");
                  const destLabel = formatDestination(
                    tx.destination,
                    tx.destinationName,
                    tx.title ?? tx.description ?? "Transaction",
                  );
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="flex w-full items-center justify-between gap-3 rounded-control border border-border p-3.5 text-left text-caption"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate font-semibold text-text-primary">
                          {destLabel}
                        </p>
                        <p className="tabular-nums text-caption text-text-secondary">
                          {tx.reference ?? tx.id.slice(0, 12)} ·{" "}
                          {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("en-NG") : "—"}
                        </p>
                        <StatusBadge status={tx.status} />
                      </div>
                      <div className="text-right">
                        <p
                          className={cn(
                            "font-semibold tabular-nums",
                            amt > 0
                              ? "text-status-success"
                              : isWallet
                                ? "text-primary-text"
                                : "text-status-error",
                          )}
                        >
                          {formatNgn(amt, { signed: true, forceDecimals: true })}
                        </p>
                        <Download className="ml-auto mt-1 h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-caption text-text-secondary">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total entries)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pageParam <= 1}
                    onClick={() => updateUrlParams({ page: String(pageParam - 1) })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pageParam >= meta.totalPages}
                    onClick={() => updateUrlParams({ page: String(pageParam + 1) })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {(() => {
        const paramTxId =
          transactionIdParam && openedParamTxId !== transactionIdParam ? transactionIdParam : null;
        const matchedParamTx = paramTxId ? items.find((i) => i.id === paramTxId) ?? null : null;
        const activeModalTxId = selectedTx?.id ?? paramTxId;
        const activeFallbackTx = selectedTx ?? matchedParamTx;
        return (
          <TransactionDetailModal
            transactionId={activeModalTxId}
            fallbackTx={activeFallbackTx}
            open={Boolean(activeModalTxId)}
            onOpenChange={(o) => {
              if (!o) {
                setSelectedTx(null);
                if (transactionIdParam) {
                  setOpenedParamTxId(transactionIdParam);
                }
              }
            }}
          />
        );
      })()}
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <React.Suspense fallback={<CardSkeleton rows={5} />}>
      <TransactionsContent />
    </React.Suspense>
  );
}
