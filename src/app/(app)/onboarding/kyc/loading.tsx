import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function KycLoading() {
  return (
    <div aria-busy="true" aria-label="Loading KYC verification" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <CardSkeleton rows={3} label="Loading KYC steps" />
        </div>
        <div className="lg:col-span-8">
          <CardSkeleton rows={5} label="Loading KYC form" />
        </div>
      </div>
    </div>
  );
}
