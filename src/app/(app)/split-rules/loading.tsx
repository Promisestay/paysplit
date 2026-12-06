import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function SplitRulesLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Split Rules" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-44" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-36" />
        </div>
      </div>
      <Skeleton className="h-36 w-full rounded-card" />
      <CardSkeleton rows={5} label="Loading split rules table" />
    </div>
  );
}
