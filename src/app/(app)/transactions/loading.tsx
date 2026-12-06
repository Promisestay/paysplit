import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function TransactionsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Transactions" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-44" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-44" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
      <CardSkeleton rows={6} label="Loading ledger entries" />
    </div>
  );
}
