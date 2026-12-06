import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function SplitRunDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Split Execution details" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-card" />
        ))}
      </div>
      <CardSkeleton rows={5} label="Loading split run breakdown" />
    </div>
  );
}
