import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function SplitRuleDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Split Rule details" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-60" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <Skeleton className="h-32 w-full rounded-card" />
      <CardSkeleton rows={4} label="Loading execution history" />
    </div>
  );
}
