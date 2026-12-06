import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Settings" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <CardSkeleton rows={4} label="Loading profile settings" />
        <CardSkeleton rows={4} label="Loading salary schedule" />
        <CardSkeleton rows={4} label="Loading notification preferences" />
        <CardSkeleton rows={3} label="Loading security settings" />
      </div>
    </div>
  );
}
