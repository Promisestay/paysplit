import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function BeneficiaryDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Loading Beneficiary details" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <CardSkeleton rows={4} label="Loading Beneficiary summary" />
        </div>
        <div className="lg:col-span-7">
          <CardSkeleton rows={5} label="Loading transfer history" />
        </div>
      </div>
    </div>
  );
}
