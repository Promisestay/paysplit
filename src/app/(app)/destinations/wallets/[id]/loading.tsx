import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function WalletDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Wallet details" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-card" />
        ))}
      </div>
      <CardSkeleton rows={4} label="Loading Wallet transactions" />
    </div>
  );
}
