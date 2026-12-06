import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function NotificationsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Notifications" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-44" />
        </div>
        <Skeleton className="h-9 w-36" />
      </div>
      <CardSkeleton rows={5} label="Loading notifications list" />
    </div>
  );
}
