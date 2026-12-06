"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CheckCircle2, Lock, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/controls";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AlertBanner } from "@/components/ui/alert-banner";
import { WalletFormModal } from "@/components/destinations/wallet-form-modal";
import { SplitRuleModal } from "@/components/split-rules/split-rule-modal";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { useSession } from "@/context/session-context";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import {
  queryKeys,
  useSalaryAccount,
  useSplitRules,
  useWalletDetail,
  useWalletTransactions,
} from "@/lib/api/hooks";
import { formatCategory, formatDestination, formatTransactionType } from "@/lib/api/formatters";
import { formatNgn, koboToNairaString, toKobo } from "@/lib/money/kobo";
import { isKycApproved } from "@/lib/utils/mask";
import { cn } from "@/lib/utils/cn";
import { SplitRuleSchema, TransactionSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type TxItem = z.infer<typeof TransactionSchema>;
type SplitRuleItem = z.infer<typeof SplitRuleSchema>;

export default function WalletDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, onboarding } = useSession();

  const walletId = params.id;
  const walletQuery = useWalletDetail(walletId);
  const salaryAccountQuery = useSalaryAccount();
  const rulesQuery = useSplitRules({ limit: 100 });

  const [txFilter, setTxFilter] = React.useState<"all" | "allocated" | "moved">("all");
  const [txSearch, setTxSearch] = React.useState("");
  const [txPage, setTxPage] = React.useState(1);

  const txQuery = useWalletTransactions(walletId, {
    page: txPage,
    limit: 10,
    filter: txFilter,
    search: txSearch || undefined,
  });

  const [editOpen, setEditOpen] = React.useState(false);
  const [ruleModalOpen, setRuleModalOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [selectedTx, setSelectedTx] = React.useState<TxItem | null>(null);

  const [moveOpen, setMoveOpen] = React.useState(false);
  const [moveStep, setMoveStep] = React.useState<"amount" | "confirm" | "result">("amount");
  const [moveAmountInput, setMoveAmountInput] = React.useState("");
  const [moveError, setMoveError] = React.useState<string | null>(null);
  const [moveServerError, setMoveServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [moveIdempotencyKey, setMoveIdempotencyKey] = React.useState("");
  const [moveResult, setMoveResult] = React.useState<Record<string, unknown> | null>(null);

  const kycStatus = String(user?.kycStatus ?? onboarding?.kycStatus ?? "not_started");
  const kycOk = isKycApproved(kycStatus);

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/wallets/${walletId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      router.replace("/destinations?tab=wallets");
    },
    onError: (err) => setDeleteError(normalizeError(err)),
  });

  const removeTargetMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/wallets/${walletId}`, {
        method: "PATCH",
        body: JSON.stringify({ targetAmount: null }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.walletDetail(walletId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
    },
  });

  const moveMutation = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>(`/wallets/${walletId}/move`, {
        method: "POST",
        idempotencyKey: moveIdempotencyKey,
        body: JSON.stringify({ amount: toKobo(moveAmountInput) }),
      }),
    onSuccess: (res) => {
      setMoveResult(res);
      setMoveStep("result");
      void queryClient.invalidateQueries({ queryKey: queryKeys.walletDetail(walletId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
      void queryClient.invalidateQueries({ queryKey: queryKeys.salaryAccount });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (err) => setMoveServerError(normalizeError(err)),
  });

  if (walletQuery.isPending) {
    return <CardSkeleton rows={5} />;
  }

  if (walletQuery.isError) {
    return (
      <ErrorState error={normalizeError(walletQuery.error)} onRetry={() => void walletQuery.refetch()} />
    );
  }

  const wallet = walletQuery.data;
  if (!wallet) {
    return (
      <EmptyState
        title="Wallet not found"
        description="The requested Wallet could not be located."
        action={
          <Button asChild>
            <Link href="/destinations?tab=wallets">Back to Wallets</Link>
          </Button>
        }
      />
    );
  }

  const availableKobo = wallet.availableBalance ?? wallet.balance ?? 0;
  const totalAllocatedKobo = wallet.totalAllocated ?? 0;
  const totalMovedBackKobo = wallet.totalMovedBack ?? 0;
  const pendingKobo = wallet.pendingAmount ?? 0;
  const hasTarget = typeof wallet.targetAmount === "number" && wallet.targetAmount > 0;
  const progressPct = hasTarget
    ? Math.min(100, Math.round((availableKobo / wallet.targetAmount!) * 100))
    : 0;

  const linkedRule =
    ((wallet.linkedRule as SplitRuleItem | null | undefined) ??
      (rulesQuery.data?.items ?? []).find((r) => r.walletId === wallet.id || r.destinationId === wallet.id)) ??
    null;

  const canDelete = availableKobo === 0 && pendingKobo === 0;
  const canMove = kycOk && availableKobo > 0;
  const moveDisabledReason = !kycOk
    ? "Complete KYC verification to move Wallet funds back to your salary account."
    : availableKobo <= 0
      ? "No available Wallet balance to move."
      : undefined;

  const openMoveFlow = () => {
    setMoveStep("amount");
    setMoveAmountInput("");
    setMoveError(null);
    setMoveServerError(null);
    setMoveResult(null);
    setMoveIdempotencyKey(crypto.randomUUID());
    setMoveOpen(true);
  };

  const validateMoveAmount = () => {
    setMoveError(null);
    let kobo = 0;
    try {
      kobo = toKobo(moveAmountInput);
    } catch {
      setMoveError("Enter a valid positive amount.");
      return;
    }
    if (kobo <= 0) {
      setMoveError("Amount must be greater than zero.");
      return;
    }
    if (kobo > availableKobo) {
      setMoveError(`Amount cannot exceed available balance (${formatNgn(availableKobo)}).`);
      return;
    }
    setMoveStep("confirm");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-page-title text-text-primary">{wallet.name}</h1>
            <span className="rounded-pill border border-border bg-surface px-2.5 py-0.5 text-badge text-text-secondary">
              {formatCategory(wallet.category, wallet.categoryName, "Wallet")}
            </span>
          </div>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            /{" "}
            <Link href="/destinations?tab=wallets" className="text-primary-text underline underline-offset-2">
              Destinations
            </Link>{" "}
            / <span>{wallet.name}</span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Wallet
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canDelete}
            title={
              !canDelete
                ? "Wallets with a balance or pending transactions cannot be deleted"
                : undefined
            }
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="h-3.5 w-3.5 text-status-error" aria-hidden="true" />
            Delete
          </Button>
          <Button
            size="sm"
            disabled={!canMove}
            title={moveDisabledReason}
            onClick={openMoveFlow}
          >
            {!kycOk ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />}
            Move to Salary Account
          </Button>
        </div>
      </div>

      {!kycOk ? (
        <AlertBanner
          tone="info"
          title="Wallet movement locked until KYC approval"
          description="You can edit this Wallet and configure a paused split rule, while moving money back to your salary account requires KYC approval."
          action={
            <Button asChild size="sm">
              <Link href="/onboarding/kyc">Complete KYC</Link>
            </Button>
          }
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Available Balance</p>
            <p className="mt-2 text-kpi tabular-nums text-text-primary">
              {formatNgn(availableKobo)}
            </p>
            {pendingKobo > 0 ? (
              <p className="mt-1 text-caption text-status-warning">
                Pending: {formatNgn(pendingKobo)}
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Total Allocated</p>
            <p className="mt-2 text-kpi tabular-nums text-text-primary">
              {formatNgn(totalAllocatedKobo)}
            </p>
            <p className="mt-1 text-caption text-text-secondary">Cumulative salary split</p>
          </CardContent>
        </Card>
        <Card tint>
          <CardContent className="p-5">
            <p className="text-label text-text-secondary">Total Moved Back</p>
            <p className="mt-2 text-kpi tabular-nums text-text-primary">
              {formatNgn(totalMovedBackKobo)}
            </p>
            <p className="mt-1 text-caption text-text-secondary">Internal moves to salary account</p>
          </CardContent>
        </Card>
        <Card tint>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-label text-text-secondary">Goal Progress Target</p>
              {hasTarget ? (
                <button
                  type="button"
                  onClick={() => removeTargetMutation.mutate()}
                  className="text-button-sm text-primary-text hover:underline"
                >
                  Remove target
                </button>
              ) : null}
            </div>
            {hasTarget ? (
              <div className="mt-2 space-y-2">
                <div className="flex items-center justify-between text-caption">
                  <span className="font-semibold text-text-primary">
                    {formatNgn(wallet.targetAmount!)}
                  </span>
                  <span className="font-semibold text-text-primary">{progressPct}%</span>
                </div>
                <ProgressBar value={progressPct} label="Wallet goal progress" />
                <p className="text-caption text-text-secondary">
                  Informational only — does not lock funds.
                </p>
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                <p className="text-caption text-text-secondary">No target set</p>
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  Set Target
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Linked Split Rule</CardTitle>
          <Button variant="outline" size="sm" onClick={() => setRuleModalOpen(true)}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {linkedRule ? "Reconfigure Rule" : "Create Split Rule"}
          </Button>
        </CardHeader>
        <CardContent>
          {linkedRule ? (
            <div className="flex flex-wrap items-center justify-between gap-4 text-caption">
              <div>
                <p className="text-card-title font-semibold text-text-primary">{linkedRule.name}</p>
                <p className="text-text-secondary">
                  {linkedRule.method === "fixed"
                    ? `${formatNgn(linkedRule.value)} per cycle`
                    : `${linkedRule.value}% of original salary`}{" "}
                  · Priority {linkedRule.priority}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={linkedRule.status} />
                <Link
                  href={`/split-rules/${linkedRule.id}`}
                  className="text-button-sm text-primary-text hover:underline"
                >
                  View rule details
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-caption text-text-secondary">
              No split rule is linked to this Wallet yet. Each Wallet can have at most one split rule.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Wallet Transaction History</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Search wallet transactions"
              placeholder="Search reference"
              value={txSearch}
              onChange={(e) => {
                setTxSearch(e.target.value);
                setTxPage(1);
              }}
              className="h-8 w-44 text-caption"
            />
            <div className="inline-flex rounded-control border border-border bg-background p-0.5 text-button-sm">
              {(["all", "allocated", "moved"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setTxFilter(f);
                    setTxPage(1);
                  }}
                  className={cn(
                    "rounded-control px-2.5 py-1 font-medium capitalize",
                    txFilter === f ? "bg-ink text-white" : "text-text-secondary",
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {txQuery.isPending ? (
            <CardSkeleton rows={3} />
          ) : txQuery.isError ? (
            <ErrorState error={normalizeError(txQuery.error)} onRetry={() => void txQuery.refetch()} />
          ) : (txQuery.data?.items ?? []).length === 0 ? (
            <EmptyState
              title="No transactions for this Wallet yet"
              description="Allocations from salary splits and moves back to your salary account will appear here."
            />
          ) : (
            <div className="divide-y divide-border text-table-cell">
              {txQuery.data!.items.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTx(tx)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-background/80"
                >
                  <div>
                    <p className="font-medium text-text-primary">
                      {formatDestination(
                        tx.destination,
                        tx.destinationName,
                        tx.description ?? (tx.type ? formatTransactionType(tx.type) : tx.reference) ?? "Wallet movement",
                      )}
                    </p>
                    <p className="text-text-secondary">
                      {tx.reference ?? tx.id} ·{" "}
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("en-NG") : "—"}
                    </p>
                  </div>
                  <StatusBadge status={tx.status} />
                  <span className="font-semibold text-primary-text">
                    {formatNgn(tx.signedAmount ?? tx.amount ?? 0, { signed: true })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <WalletFormModal open={editOpen} onOpenChange={setEditOpen} wallet={wallet} />

      <SplitRuleModal
        open={ruleModalOpen}
        onOpenChange={setRuleModalOpen}
        rule={linkedRule}
        preselectedType="wallet"
        preselectedDestinationId={wallet.id}
        kycApproved={kycOk}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent
          title="Delete Wallet?"
          description="Deleting this Wallet also removes any linked split rule. Historical transactions remain in your ledger."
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
              loadingText="Deleting…"
              onClick={() => deleteMutation.mutate()}
            >
              Delete Wallet
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent
          title="Move to Salary Account"
          description="Internal transfer from this Wallet back to your dedicated salary collection account."
        >
          {moveServerError ? (
            <AlertBanner
              tone="error"
              title={moveServerError.title}
              description={moveServerError.message}
              className="mb-4"
            />
          ) : null}

          {moveStep === "amount" ? (
            <div className="space-y-4">
              <div className="rounded-control border border-border bg-background p-3 text-caption">
                <p className="text-text-secondary">Available in {wallet.name}</p>
                <p className="mt-0.5 text-body-lg font-semibold tabular-nums text-text-primary">
                  {formatNgn(availableKobo)}
                </p>
              </div>
              <Field id="move-amount" label="Amount to move (₦)" required error={moveError ?? undefined}>
                {({ id, hasError, ...aria }) => (
                  <div className="flex gap-2">
                    <Input
                      id={id}
                      inputMode="decimal"
                      placeholder="e.g., 50000"
                      value={moveAmountInput}
                      onChange={(e) => setMoveAmountInput(e.target.value)}
                      hasError={hasError}
                      {...aria}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setMoveAmountInput(koboToNairaString(availableKobo))}
                    >
                      Max
                    </Button>
                  </div>
                )}
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setMoveOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={validateMoveAmount}>Review Move</Button>
              </div>
            </div>
          ) : null}

          {moveStep === "confirm" ? (
            <div className="space-y-4">
              <dl className="divide-y divide-border rounded-card border border-border bg-background px-4 text-caption">
                <div className="flex justify-between py-3">
                  <dt className="text-text-secondary">Source Wallet</dt>
                  <dd className="font-semibold text-text-primary">{wallet.name}</dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-text-secondary">Destination</dt>
                  <dd className="font-semibold text-text-primary">
                    Salary Account ({salaryAccountQuery.data?.accountNumber ?? "Dedicated Account"})
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-text-secondary">Amount</dt>
                  <dd className="font-semibold text-primary-text">
                    {formatNgn(toKobo(moveAmountInput))}
                  </dd>
                </div>
              </dl>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setMoveStep("amount")}>
                  Back
                </Button>
                <Button
                  loading={moveMutation.isPending}
                  loadingText="Moving funds…"
                  onClick={() => moveMutation.mutate()}
                >
                  Confirm Move
                </Button>
              </div>
            </div>
          ) : null}

          {moveStep === "result" ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-successBg text-status-success">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-card-title font-semibold text-text-primary">
                Movement submitted ({String(moveResult?.status ?? "completed")})
              </p>
              {typeof moveResult?.fee === "number" ? (
                <p className="text-caption text-text-secondary">Fee: {formatNgn(moveResult.fee)}</p>
              ) : null}
              <Button className="w-full" onClick={() => setMoveOpen(false)}>
                Done
              </Button>
            </div>
          ) : null}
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
