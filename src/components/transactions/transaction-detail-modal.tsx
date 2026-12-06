"use client";

import * as React from "react";
import Link from "next/link";
import { Download, Info } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { useTransactionDetail } from "@/lib/api/hooks";
import {
  formatDestination,
  formatSource,
  formatTransactionDirection,
  formatTransactionType,
  getDestinationHref,
} from "@/lib/api/formatters";
import { normalizeError } from "@/lib/api/error-normalizer";
import { formatNgn } from "@/lib/money/kobo";
import { downloadTransactionReceiptPdf } from "@/lib/export/statements";
import { TransactionSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type TxItem = z.infer<typeof TransactionSchema>;

export function TransactionDetailModal({
  transactionId,
  fallbackTx,
  open,
  onOpenChange,
}: {
  transactionId: string | null;
  fallbackTx?: TxItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const detailQuery = useTransactionDetail(open ? transactionId : null);
  const [downloading, setDownloading] = React.useState(false);

  const tx = detailQuery.data ?? fallbackTx ?? null;
  const statusLower = (tx?.status ?? "").toLowerCase();
  const isSuccess = statusLower === "success" || statusLower === "completed";
  const isUncertain = statusLower === "pending" || statusLower === "processing" || statusLower === "retrying";

  const handleReceipt = async () => {
    if (!tx) return;
    setDownloading(true);
    try {
      await downloadTransactionReceiptPdf(tx);
    } finally {
      setDownloading(false);
    }
  };

  const amountKobo = tx ? (tx.signedAmount ?? tx.amount ?? 0) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Transaction Details" className="max-w-md">
        {detailQuery.isPending && !tx ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : detailQuery.isError && !tx ? (
          <ErrorState
            error={normalizeError(detailQuery.error)}
            onRetry={() => void detailQuery.refetch()}
          />
        ) : tx ? (
          <div className="space-y-4">
            <div className="rounded-card border border-border bg-background p-5 text-center">
              <p className="text-caption text-text-secondary">
                {amountKobo >= 0 ? "Credit Amount" : "Disbursed Amount"}
              </p>
              <p className="mt-1 text-kpi tabular-nums text-text-primary">
                {formatNgn(amountKobo, { signed: true, forceDecimals: true })}
              </p>
              <div className="mt-2 flex justify-center">
                <StatusBadge status={tx.status} />
              </div>
            </div>

            {isUncertain ? (
              <div className="flex items-start gap-2 rounded-control border border-sky-200 bg-primary-tint/60 p-3 text-caption text-text-primary">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" aria-hidden="true" />
                <span>
                  This transfer is awaiting provider confirmation and is being reconciled before any retry.
                </span>
              </div>
            ) : null}

            {statusLower === "failed" && tx.failureReason ? (
              <div className="rounded-control border border-red-200 bg-status-errorBg/70 p-3 text-caption text-status-error">
                <p className="font-semibold">Failure reason</p>
                <p className="mt-0.5">{tx.failureReason}</p>
              </div>
            ) : null}

            <dl className="divide-y divide-border text-caption">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-text-secondary">Reference</dt>
                <dd className="tabular-nums font-medium text-text-primary">{tx.reference ?? tx.id}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-text-secondary">Type</dt>
                <dd className="font-medium text-text-primary">{formatTransactionType(tx.type)}</dd>
              </div>
              {tx.direction ? (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-text-secondary">Direction</dt>
                  <dd className="font-medium text-text-primary">
                    {formatTransactionDirection(tx.direction)}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-text-secondary">Source</dt>
                <dd className="font-medium text-text-primary">
                  {formatSource(tx.source, tx.title ?? "PaySplit Salary Account")}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-text-secondary">Destination</dt>
                <dd className="font-medium text-text-primary">
                  {(() => {
                    const destLabel = formatDestination(
                      tx.destination,
                      tx.destinationName,
                      tx.description ?? "—",
                    );
                    const destHref = getDestinationHref(tx.destination);
                    return destHref ? (
                      <Link
                        href={destHref}
                        onClick={() => onOpenChange(false)}
                        className="text-primary-text hover:underline"
                      >
                        {destLabel}
                      </Link>
                    ) : (
                      destLabel
                    );
                  })()}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-text-secondary">Date &amp; Time</dt>
                <dd className="font-medium text-text-primary">
                  {tx.createdAt ? new Date(tx.createdAt).toLocaleString("en-NG") : "—"}
                </dd>
              </div>
              {tx.providerReference ? (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-text-secondary">Provider Reference</dt>
                  <dd className="tabular-nums font-medium text-text-primary">{tx.providerReference}</dd>
                </div>
              ) : null}
              {typeof tx.fee === "number" ? (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-text-secondary">Fee</dt>
                  <dd className="font-medium text-text-primary">{formatNgn(tx.fee)}</dd>
                </div>
              ) : null}
              {tx.splitRuleId ? (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-text-secondary">Related Split Rule</dt>
                  <dd>
                    <Link
                      href={`/split-rules/${tx.splitRuleId}`}
                      onClick={() => onOpenChange(false)}
                      className="font-medium text-primary-text hover:underline"
                    >
                      View rule
                    </Link>
                  </dd>
                </div>
              ) : null}
              {tx.splitRunId ? (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-text-secondary">Related Split Execution</dt>
                  <dd>
                    <Link
                      href={`/split-runs/${tx.splitRunId}`}
                      onClick={() => onOpenChange(false)}
                      className="font-medium text-primary-text hover:underline"
                    >
                      View execution
                    </Link>
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {isSuccess ? (
                <Button
                  loading={downloading}
                  loadingText="Downloading…"
                  onClick={() => void handleReceipt()}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download Receipt (PDF)
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
