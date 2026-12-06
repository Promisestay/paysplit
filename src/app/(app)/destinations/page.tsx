"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Trash2, Users, Wallet as WalletIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/controls";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AlertBanner } from "@/components/ui/alert-banner";
import { WalletFormModal } from "@/components/destinations/wallet-form-modal";
import { BeneficiaryFormModal } from "@/components/destinations/beneficiary-form-modal";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import {
  useBeneficiaries,
  useWalletActivity,
  useWallets,
} from "@/lib/api/hooks";
import { formatCategory, formatDestination } from "@/lib/api/formatters";
import { formatNgn } from "@/lib/money/kobo";
import { maskIdentifier } from "@/lib/utils/mask";
import { cn } from "@/lib/utils/cn";
import { BeneficiarySchema, TransactionSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type BenItem = z.infer<typeof BeneficiarySchema>;
type TxItem = z.infer<typeof TransactionSchema>;

const WALLET_ACCENT_STYLES: Record<string, string> = {
  green: "bg-wallet-greenBg border-emerald-200",
  orange: "bg-wallet-orangeBg border-orange-200",
  purple: "bg-wallet-purpleBg border-purple-200",
  blue: "bg-wallet-blueBg border-sky-200",
  red: "bg-wallet-redBg border-red-200",
  yellow: "bg-wallet-yellowBg border-amber-200",
  teal: "bg-wallet-tealBg border-teal-200",
  pink: "bg-wallet-pinkBg border-pink-200",
};

function DestinationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const tab = searchParams.get("tab") === "beneficiaries" ? "beneficiaries" : "wallets";

  const [walletModalOpen, setWalletModalOpen] = React.useState(false);
  const [benModalOpen, setBenModalOpen] = React.useState(false);
  const [editingBen, setEditingBen] = React.useState<BenItem | null>(null);
  const [deletingBen, setDeletingBen] = React.useState<BenItem | null>(null);
  const [deleteError, setDeleteError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  const [activityDir, setActivityDir] = React.useState<"all" | "in" | "out">("all");
  const [activitySearch, setActivitySearch] = React.useState("");
  const [activityPage, setActivityPage] = React.useState(1);

  const [benStatus, setBenStatus] = React.useState<"all" | "active" | "paused">("all");
  const [benSearch, setBenSearch] = React.useState("");
  const [benPage, setBenPage] = React.useState(1);
  const [revealedIds, setRevealedIds] = React.useState<Record<string, boolean>>({});
  const [selectedTx, setSelectedTx] = React.useState<TxItem | null>(null);

  const walletsQuery = useWallets();
  const walletActivityQuery = useWalletActivity({
    page: activityPage,
    limit: 10,
    direction: activityDir,
    search: activitySearch || undefined,
  });
  const beneficiariesQuery = useBeneficiaries({
    page: benPage,
    limit: 10,
    status: benStatus,
    search: benSearch || undefined,
  });

  const deleteBenMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/beneficiaries/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeletingBen(null);
      setDeleteError(null);
      void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
    },
    onError: (err) => setDeleteError(normalizeError(err)),
  });

  const setTab = (next: "wallets" | "beneficiaries") => {
    router.replace(`/destinations?tab=${next}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-text-primary">Destinations</h1>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            / <span>Destinations</span>
          </nav>
        </div>

        <Button
          onClick={() => {
            if (tab === "wallets") {
              setWalletModalOpen(true);
            } else {
              setEditingBen(null);
              setBenModalOpen(true);
            }
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {tab === "wallets" ? "Create Wallet" : "Add Beneficiary"}
        </Button>
      </div>

      <div role="tablist" aria-label="Destination types" className="inline-flex rounded-control border border-border bg-surface p-1">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "wallets"}
          onClick={() => setTab("wallets")}
          className={cn(
            "rounded-control px-4 py-2 text-button-sm transition-colors",
            tab === "wallets" ? "bg-ink text-white" : "text-text-secondary hover:text-text-primary",
          )}
        >
          Wallets
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "beneficiaries"}
          onClick={() => setTab("beneficiaries")}
          className={cn(
            "rounded-control px-4 py-2 text-button-sm transition-colors",
            tab === "beneficiaries" ? "bg-ink text-white" : "text-text-secondary hover:text-text-primary",
          )}
        >
          Beneficiaries
        </button>
      </div>

      {tab === "wallets" ? (
        <div className="space-y-6">
          {walletsQuery.isPending ? (
            <CardSkeleton rows={3} />
          ) : walletsQuery.isError ? (
            <ErrorState
              error={normalizeError(walletsQuery.error)}
              onRetry={() => void walletsQuery.refetch()}
            />
          ) : (walletsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No Wallets created"
              description="Create purpose-based Wallets for savings, rent, emergencies, or education."
              icon={<WalletIcon className="h-5 w-5" aria-hidden="true" />}
              action={
                <Button onClick={() => setWalletModalOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Wallet
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {walletsQuery.data!.map((wallet) => {
                const balance = wallet.balance ?? 0;
                const hasTarget = typeof wallet.targetAmount === "number" && wallet.targetAmount > 0;
                const pct = hasTarget
                  ? Math.min(100, Math.round((balance / wallet.targetAmount!) * 100))
                  : 0;
                const catLabel = formatCategory(wallet.category, wallet.categoryName, "Wallet");
                const cardStyle =
                  WALLET_ACCENT_STYLES[wallet.accentColor ?? "blue"] ?? WALLET_ACCENT_STYLES.blue;
                const iconBg =
                  wallet.accentColor === "green"
                    ? "bg-wallet-greenText text-white"
                    : wallet.accentColor === "orange" || wallet.accentColor === "red"
                      ? "bg-wallet-orangeText text-white"
                      : wallet.accentColor === "purple"
                        ? "bg-wallet-purpleText text-white"
                        : "bg-primary-text text-white";

                return (
                  <Card key={wallet.id} className={cn("border", cardStyle)}>
                    <CardContent className="space-y-4 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-control", iconBg)}>
                            <WalletIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-card-title font-semibold text-text-primary">{wallet.name}</p>
                            <p className="text-caption text-text-secondary">{catLabel}</p>
                          </div>
                        </div>
                        <p className="shrink-0 text-body-lg font-semibold tabular-nums text-text-primary">
                          {formatNgn(balance)}
                        </p>
                      </div>

                      {hasTarget ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-caption">
                            <span className="text-text-secondary">
                              Target: {formatNgn(wallet.targetAmount!)}
                            </span>
                            <span className="font-semibold text-text-primary">{pct}%</span>
                          </div>
                          <ProgressBar value={pct} label={`${wallet.name} target progress`} />
                          <p className="text-caption text-text-secondary">
                            Target is informational only and does not lock funds.
                          </p>
                        </div>
                      ) : (
                        <p className="text-caption text-text-secondary">No target amount set</p>
                      )}

                      <div className="flex items-center justify-between border-t border-black/10 pt-3 text-caption">
                        <span className="text-text-secondary">
                          {wallet.createdAt
                            ? `Created ${new Date(wallet.createdAt).toLocaleDateString("en-NG")}`
                            : "Wallet"}
                        </span>
                        <Link
                          href={`/destinations/wallets/${wallet.id}`}
                          className="font-semibold text-primary-text hover:underline"
                        >
                          View wallet -&gt;
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <Card>
            <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>All Wallet Activity</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label="Search wallet activity"
                  placeholder="Search reference or wallet"
                  value={activitySearch}
                  onChange={(e) => {
                    setActivitySearch(e.target.value);
                    setActivityPage(1);
                  }}
                  className="h-8 w-44 text-caption"
                />
                <div className="inline-flex rounded-control border border-border bg-background p-0.5 text-button-sm">
                  {([
                    ["all", "All"],
                    ["in", "Money in"],
                    ["out", "Money out"],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActivityDir(key);
                        setActivityPage(1);
                      }}
                      className={cn(
                        "min-h-[28px] rounded-control px-2.5 py-1 font-medium",
                        activityDir === key ? "bg-ink text-white" : "text-text-secondary",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {walletActivityQuery.isPending ? (
                <CardSkeleton rows={3} />
              ) : walletActivityQuery.isError ? (
                <ErrorState
                  error={normalizeError(walletActivityQuery.error)}
                  onRetry={() => void walletActivityQuery.refetch()}
                />
              ) : (walletActivityQuery.data?.items ?? []).length === 0 ? (
                <EmptyState
                  title="No Wallet activity yet"
                  description="Salary allocations to Wallets and movements back to your salary account will appear here."
                />
              ) : (
                <div className="space-y-4">
                  <div className="divide-y divide-border">
                    {walletActivityQuery.data!.items.map((tx) => {
                      const amt = tx.signedAmount ?? tx.amount ?? 0;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className="flex w-full items-center justify-between gap-3 py-3 text-left text-table-cell hover:bg-background/70"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-text-primary">
                              {formatDestination(
                                tx.destination,
                                tx.destinationName,
                                tx.title ?? tx.description ?? tx.reference ?? "Wallet activity",
                              )}
                            </p>
                            <p className="text-text-secondary">
                              {tx.reference ?? tx.id} ·{" "}
                              {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("en-NG") : "—"}
                            </p>
                          </div>
                          <StatusBadge status={tx.status} />
                          <span
                            className={cn(
                              "w-24 text-right font-semibold",
                              amt >= 0 ? "text-status-success" : "text-primary-text",
                            )}
                          >
                            {formatNgn(amt, { signed: true })}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-caption text-text-secondary">
                    <span>
                      Page {walletActivityQuery.data!.meta.page} of{" "}
                      {walletActivityQuery.data!.meta.totalPages}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activityPage <= 1}
                        onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activityPage >= walletActivityQuery.data!.meta.totalPages}
                        onClick={() => setActivityPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>All Beneficiaries</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Search beneficiaries"
                placeholder="Search name, bank, or digits"
                value={benSearch}
                onChange={(e) => {
                  setBenSearch(e.target.value);
                  setBenPage(1);
                }}
                className="h-8 w-48 text-caption"
              />
              <div className="inline-flex rounded-control border border-border bg-background p-0.5 text-button-sm">
                {(["all", "active", "paused"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setBenStatus(st);
                      setBenPage(1);
                    }}
                    className={cn(
                      "rounded-control px-2.5 py-1 font-medium capitalize",
                      benStatus === st ? "bg-ink text-white" : "text-text-secondary",
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {beneficiariesQuery.isPending ? (
              <CardSkeleton rows={4} />
            ) : beneficiariesQuery.isError ? (
              <ErrorState
                error={normalizeError(beneficiariesQuery.error)}
                onRetry={() => void beneficiariesQuery.refetch()}
              />
            ) : (beneficiariesQuery.data?.items ?? []).length === 0 ? (
              <EmptyState
                title="No Beneficiaries saved"
                description="Save external bank recipients for rent, family support, or bills. Saving never starts a transfer."
                icon={<Users className="h-5 w-5" aria-hidden="true" />}
                action={
                  <Button
                    onClick={() => {
                      setEditingBen(null);
                      setBenModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Beneficiary
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-table-cell">
                    <thead className="border-b border-border text-table-header text-text-secondary">
                      <tr>
                        <th className="py-2.5 pr-3 font-medium">Recipient</th>
                        <th className="py-2.5 pr-3 font-medium">Bank</th>
                        <th className="py-2.5 pr-3 font-medium">Account Number</th>
                        <th className="py-2.5 pr-3 font-medium">Category</th>
                        <th className="py-2.5 pr-3 font-medium">Status</th>
                        <th className="py-2.5 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {beneficiariesQuery.data!.items.map((ben) => {
                        const revealed = Boolean(revealedIds[ben.id]);
                        const acctRaw = ben.accountNumber ?? ben.maskedAccountNumber ?? "";
                        const catName = formatCategory(ben.category, ben.categoryName, "—");
                        return (
                          <tr key={ben.id}>
                            <td className="py-3 pr-3 font-medium text-text-primary">
                              <Link
                                href={`/destinations/beneficiaries/${ben.id}`}
                                className="hover:text-primary-text hover:underline"
                              >
                                {ben.accountName ?? ben.name ?? "Beneficiary"}
                              </Link>
                            </td>
                            <td className="py-3 pr-3 text-text-secondary">{ben.bankName ?? "—"}</td>
                            <td className="py-3 pr-3 tabular-nums text-text-primary">
                              <span className="inline-flex items-center gap-1.5">
                                {revealed && ben.accountNumber
                                  ? ben.accountNumber
                                  : maskIdentifier(acctRaw, 4)}
                                {ben.accountNumber ? (
                                  <button
                                    type="button"
                                    aria-label={revealed ? "Hide account number" : "Reveal account number"}
                                    onClick={() =>
                                      setRevealedIds((prev) => ({
                                        ...prev,
                                        [ben.id]: !prev[ben.id],
                                      }))
                                    }
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-text-secondary hover:text-text-primary"
                                  >
                                    {revealed ? (
                                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                    ) : (
                                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                ) : null}
                              </span>
                            </td>
                            <td className="py-3 pr-3">
                              <span className="rounded-pill border border-border bg-background px-2 py-0.5 text-badge">
                                {catName}
                              </span>
                            </td>
                            <td className="py-3 pr-3">
                              <StatusBadge status={ben.status} />
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button asChild variant="ghost" size="icon" aria-label="View beneficiary">
                                  <Link href={`/destinations/beneficiaries/${ben.id}`}>
                                    <Eye className="h-4 w-4" aria-hidden="true" />
                                  </Link>
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Edit beneficiary"
                                  onClick={() => {
                                    setEditingBen(ben);
                                    setBenModalOpen(true);
                                  }}
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Delete beneficiary"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeletingBen(ben);
                                  }}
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
                  {beneficiariesQuery.data!.items.map((ben) => (
                    <div
                      key={ben.id}
                      className="rounded-control border border-border p-3.5 text-caption"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            href={`/destinations/beneficiaries/${ben.id}`}
                            className="font-semibold text-text-primary hover:text-primary-text"
                          >
                            {ben.accountName ?? ben.name ?? "Beneficiary"}
                          </Link>
                          <p className="text-text-secondary">
                            {ben.bankName ?? "Bank"} ·{" "}
                            {maskIdentifier(ben.accountNumber ?? ben.maskedAccountNumber, 4)}
                          </p>
                        </div>
                        <StatusBadge status={ben.status} />
                      </div>
                      <div className="mt-3 flex justify-end gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/destinations/beneficiaries/${ben.id}`}>View</Link>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingBen(ben);
                            setBenModalOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-caption text-text-secondary">
                  <span>
                    Page {beneficiariesQuery.data!.meta.page} of{" "}
                    {beneficiariesQuery.data!.meta.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={benPage <= 1}
                      onClick={() => setBenPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={benPage >= beneficiariesQuery.data!.meta.totalPages}
                      onClick={() => setBenPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <WalletFormModal open={walletModalOpen} onOpenChange={setWalletModalOpen} />
      <BeneficiaryFormModal
        open={benModalOpen}
        onOpenChange={setBenModalOpen}
        beneficiary={editingBen}
      />

      <Dialog open={Boolean(deletingBen)} onOpenChange={(o) => !o && setDeletingBen(null)}>
        <DialogContent
          title="Remove Beneficiary?"
          description="Removing this Beneficiary deletes any linked split rule, while preserving all historical transfer records."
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
            <Button variant="outline" onClick={() => setDeletingBen(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteBenMutation.isPending}
              loadingText="Removing…"
              onClick={() => deletingBen && deleteBenMutation.mutate(deletingBen.id)}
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

export default function DestinationsPage() {
  return (
    <React.Suspense fallback={<CardSkeleton rows={4} />}>
      <DestinationsContent />
    </React.Suspense>
  );
}
