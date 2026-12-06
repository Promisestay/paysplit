"use client";

import Link from "next/link";
import { ChevronRight, Wallet as WalletIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { normalizeError } from "@/lib/api/error-normalizer";
import { useWallets } from "@/lib/api/hooks";
import { formatCategory } from "@/lib/api/formatters";
import { formatNgn } from "@/lib/money/kobo";
import { cn } from "@/lib/utils/cn";

export function DashboardWalletsCard({
  onOpenCreateWallet,
}: {
  onOpenCreateWallet: () => void;
}) {
  const walletsQuery = useWallets();
  const walletsList = walletsQuery.data ?? [];

  return (
    <Card className="min-w-0 border-border/90 shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-body font-medium text-text-primary">Wallets</CardTitle>
        <Link
          href="/destinations?tab=wallets"
          aria-label="See all Wallets"
          className="inline-flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        {walletsQuery.isPending ? (
          <CardSkeleton rows={3} label="Loading Wallets" />
        ) : walletsQuery.isError ? (
          <ErrorState
            error={normalizeError(walletsQuery.error)}
            onRetry={() => void walletsQuery.refetch()}
          />
        ) : walletsList.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <h3 className="text-body font-medium text-text-primary">No Wallets yet</h3>
            <p className="mt-1 max-w-xs text-caption text-text-secondary">
              You have no wallet to display yet. Create a wallet to start automating your savings.
            </p>
            <Button size="sm" className="mt-4" onClick={onOpenCreateWallet}>
              Create Wallet
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {walletsList.slice(0, 3).map((w) => {
              const accent = w.accentColor ?? "blue";
              const rowTone =
                accent === "green"
                  ? "bg-wallet-greenBg border-emerald-200/70"
                  : accent === "orange" || accent === "red"
                    ? "bg-wallet-orangeBg border-orange-200/70"
                    : accent === "purple"
                      ? "bg-wallet-purpleBg border-purple-200/70"
                      : "bg-wallet-blueBg border-sky-200/70";
              const iconTone =
                accent === "green"
                  ? "bg-wallet-greenText text-white"
                  : accent === "orange" || accent === "red"
                    ? "bg-wallet-orangeText text-white"
                    : accent === "purple"
                      ? "bg-wallet-purpleText text-white"
                      : "bg-primary-text text-white";
              return (
                <Link
                  key={w.id}
                  href={`/destinations/wallets/${w.id}`}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-card border p-3.5 text-table-cell transition-opacity hover:opacity-90",
                    rowTone,
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-control",
                        iconTone,
                      )}
                    >
                      <WalletIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-text-primary">{w.name}</p>
                      <p className="text-caption text-text-secondary">
                        {formatCategory(w.category, w.categoryName, "Wallet")}
                      </p>
                    </div>
                  </div>
                  <span className="text-body-lg font-medium tabular-nums text-text-primary">
                    {formatNgn(w.balance ?? 0, { forceDecimals: true })}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
