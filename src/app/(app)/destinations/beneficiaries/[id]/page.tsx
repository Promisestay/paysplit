"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, Eye, EyeOff, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AlertBanner } from "@/components/ui/alert-banner";
import { BeneficiaryFormModal } from "@/components/destinations/beneficiary-form-modal";
import { SplitRuleModal } from "@/components/split-rules/split-rule-modal";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { useSession } from "@/context/session-context";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import {
  useBeneficiaryDetail,
  useBeneficiaryTransactions,
  useSplitRules,
} from "@/lib/api/hooks";
import { formatCategory } from "@/lib/api/formatters";
import { formatNgn } from "@/lib/money/kobo";
import { downloadTransactionReceiptPdf } from "@/lib/export/statements";
import { isKycApproved, maskIdentifier } from "@/lib/utils/mask";
import { SplitRuleSchema, TransactionSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type TxItem = z.infer<typeof TransactionSchema>;
type SplitRuleItem = z.infer<typeof SplitRuleSchema>;

export default function BeneficiaryDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, onboarding } = useSession();

  const beneficiaryId = params.id;
  const detailQuery = useBeneficiaryDetail(beneficiaryId);
  const rulesQuery = useSplitRules({ limit: 100 });

  const [txSearch, setTxSearch] = React.useState("");
  const [txPage, setTxPage] = React.useState(1);
  const txQuery = useBeneficiaryTransactions(beneficiaryId, {
    page: txPage,
    limit: 10,
    search: txSearch || undefined,
  });

  const [revealAcct, setRevealAcct] = React.useState(false);
  const [copiedAcct, setCopiedAcct] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [ruleOpen, setRuleOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [selectedTx, setSelectedTx] = React.useState<TxItem | null>(null);
  const [downloadingTxId, setDownloadingTxId] = React.useState<string | null>(null);

  const kycOk = isKycApproved(String(user?.kycStatus ?? onboarding?.kycStatus ?? "not_started"));

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/beneficiaries/${beneficiaryId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      router.replace("/destinations?tab=beneficiaries");
    },
    onError: (err) => setDeleteError(normalizeError(err)),
  });

  if (detailQuery.isPending) {
    return <CardSkeleton rows={5} />;
  }

  if (detailQuery.isError) {
    return (
      <ErrorState error={normalizeError(detailQuery.error)} onRetry={() => void detailQuery.refetch()} />
    );
  }

  const ben = detailQuery.data;
  if (!ben) {
    return (
      <EmptyState
        title="Beneficiary not found"
        description="This Beneficiary could not be found."
        action={
          <Button asChild>
            <Link href="/destinations?tab=beneficiaries">Back to Beneficiaries</Link>
          </Button>
        }
      />
    );
  }

  const displayName = ben.accountName ?? ben.name ?? "Beneficiary";
  const acctRaw = ben.accountNumber ?? ben.maskedAccountNumber ?? "";
  const catName = formatCategory(ben.category, ben.categoryName, "—");
  const linkedRule =
    ((ben.linkedRule as SplitRuleItem | null | undefined) ??
      (rulesQuery.data?.items ?? []).find(
        (r) => r.beneficiaryId === ben.id || r.destinationId === ben.id,
      )) ??
    null;

  const handleCopyAccount = async () => {
    if (!ben.accountNumber) return;
    await navigator.clipboard.writeText(ben.accountNumber).catch(() => undefined);
    setCopiedAcct(true);
    window.setTimeout(() => setCopiedAcct(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-page-title text-text-primary">{displayName}</h1>
            <StatusBadge status={ben.status} />
          </div>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            /{" "}
            <Link href="/destinations?tab=beneficiaries" className="text-primary-text underline underline-offset-2">
              Destinations
            </Link>{" "}
            / <span>{displayName}</span>
          </nav>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="h-3.5 w-3.5 text-status-error" aria-hidden="true" />
            Remove
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card tint>
            <CardContent className="p-5">
              <p className="text-label text-text-secondary">Total Allocated</p>
              <p className="mt-2 text-kpi tabular-nums text-text-primary">
                {formatNgn(ben.totalAllocated ?? 0)}
              </p>
              <p className="mt-1 text-caption text-text-secondary">Cumulative salary disbursements</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Linked Split Rule</CardTitle>
              <Button variant="outline" size="sm" onClick={() => setRuleOpen(true)}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {linkedRule ? "Reconfigure Rule" : "Create Split Rule"}
              </Button>
            </CardHeader>
            <CardContent>
              {linkedRule ? (
                <div className="space-y-2 text-caption">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-text-primary">{linkedRule.name}</span>
                    <StatusBadge status={linkedRule.status} />
                  </div>
                  <p className="text-text-secondary">
                    {linkedRule.method === "fixed"
                      ? `${formatNgn(linkedRule.value)} per cycle`
                      : `${linkedRule.value}% of original salary`}{" "}
                    · Priority {linkedRule.priority}
                  </p>
                  <Link
                    href={`/split-rules/${linkedRule.id}`}
                    className="inline-block font-medium text-primary-text hover:underline"
                  >
                    View rule execution history
                  </Link>
                </div>
              ) : (
                <p className="text-caption text-text-secondary">
                  No split rule configured for this Beneficiary yet.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-caption">
              <div>
                <p className="text-text-secondary">Account Number</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-body-lg font-semibold tabular-nums text-text-primary">
                    {revealAcct && ben.accountNumber
                      ? ben.accountNumber
                      : maskIdentifier(acctRaw, 4)}
                  </span>
                  {ben.accountNumber ? (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={revealAcct ? "Hide account number" : "Reveal account number"}
                        onClick={() => setRevealAcct((v) => !v)}
                      >
                        {revealAcct ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Copy account number"
                        onClick={() => void handleCopyAccount()}
                      >
                        {copiedAcct ? <Check className="h-4 w-4 text-status-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
              <div>
                <p className="text-text-secondary">Account Name</p>
                <p className="font-medium text-text-primary">{displayName}</p>
              </div>
              <div>
                <p className="text-text-secondary">Bank Name</p>
                <p className="font-medium text-text-primary">{ben.bankName ?? "—"}</p>
              </div>
              <div>
                <p className="text-text-secondary">Category</p>
                <p className="font-medium text-text-primary">{catName}</p>
              </div>
              {ben.narration ? (
                <div>
                  <p className="text-text-secondary">Narration</p>
                  <p className="font-medium text-text-primary">{ben.narration}</p>
                </div>
              ) : null}
              {ben.createdAt ? (
                <div>
                  <p className="text-text-secondary">Date Added</p>
                  <p className="font-medium text-text-primary">
                    {new Date(ben.createdAt).toLocaleDateString("en-NG")}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-7">
          <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Transfer History</CardTitle>
            <Input
              aria-label="Search transfer history"
              placeholder="Search reference or narration"
              value={txSearch}
              onChange={(e) => {
                setTxSearch(e.target.value);
                setTxPage(1);
              }}
              className="h-8 w-48 text-caption"
            />
          </CardHeader>
          <CardContent>
            {txQuery.isPending ? (
              <CardSkeleton rows={4} />
            ) : txQuery.isError ? (
              <ErrorState error={normalizeError(txQuery.error)} onRetry={() => void txQuery.refetch()} />
            ) : (txQuery.data?.items ?? []).length === 0 ? (
              <EmptyState
                title="No transfers yet"
                description="External transfers sent to this Beneficiary will appear here with downloadable receipts."
              />
            ) : (
              <div className="divide-y divide-border text-table-cell">
                {txQuery.data!.items.map((tx) => {
                  const isSuccess = ["success", "completed"].includes(tx.status.toLowerCase());
                  return (
                    <div key={tx.id} className="flex items-center justify-between gap-3 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        className="min-w-0 flex-1 text-left hover:underline"
                      >
                        <p className="truncate font-medium text-text-primary">
                          {tx.reference ?? tx.id}
                        </p>
                        <p className="text-text-secondary">
                          {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("en-NG") : "—"}
                        </p>
                      </button>
                      <StatusBadge status={tx.status} />
                      <span className="font-semibold text-status-error">
                        {formatNgn(tx.signedAmount ?? tx.amount ?? 0, { signed: true })}
                      </span>
                      {isSuccess ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          loading={downloadingTxId === tx.id}
                          aria-label={
                            downloadingTxId === tx.id
                              ? `Downloading receipt for ${tx.reference ?? tx.id}`
                              : `Download receipt for ${tx.reference ?? tx.id}`
                          }
                          onClick={async () => {
                            setDownloadingTxId(tx.id);
                            try {
                              await downloadTransactionReceiptPdf(tx);
                            } finally {
                              setDownloadingTxId(null);
                            }
                          }}
                        >
                          {downloadingTxId !== tx.id ? (
                            <Download className="h-4 w-4" aria-hidden="true" />
                          ) : null}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <BeneficiaryFormModal open={editOpen} onOpenChange={setEditOpen} beneficiary={ben} />

      <SplitRuleModal
        open={ruleOpen}
        onOpenChange={setRuleOpen}
        rule={linkedRule}
        preselectedType="beneficiary"
        preselectedDestinationId={ben.id}
        kycApproved={kycOk}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent
          title="Remove Beneficiary?"
          description="Removing a Beneficiary deletes any linked split rule but never deletes historical transfer records."
          className="max-w-sm"
        >
          {deleteError ? (
            <AlertBanner
              tone="error"
              title={deleteError.title}
              description={deleteError.message}
              className="mb-3"
            />
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              loadingText="Removing…"
              onClick={() => deleteMutation.mutate()}
            >
              Remove Beneficiary
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <TransactionDetailModal
        transactionId={selectedTx?.id ?? null}
        fallbackTx={selectedTx}
        open={Boolean(selectedTx)}
        onOpenChange={(o) => !o && setSelectedTx(null)}
      />
    </div>
  );
}
