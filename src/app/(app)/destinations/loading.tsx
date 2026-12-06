import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function DestinationsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Destinations" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-44" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <Skeleton className="h-10 w-60" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full rounded-card" />
        ))}
      </div>
      <CardSkeleton rows={4} label="Loading wallet activity" />
    </div>
  );
}
