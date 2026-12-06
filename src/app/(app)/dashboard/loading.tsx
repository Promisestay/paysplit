import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Dashboard"
      className="w-full overflow-x-clip pb-6"
    >
      <section className="hero-gradient relative w-full overflow-hidden text-white lg:h-[341px]">
        <div className="relative mx-auto flex h-full max-w-[1440px] flex-col justify-between gap-6 px-4 py-7 sm:px-6 lg:block lg:px-9 lg:py-0">
          <div className="space-y-2 lg:absolute lg:bottom-[22px] lg:left-9">
            <Skeleton className="h-7 w-52 bg-white/15" />
            <Skeleton className="h-4 w-44 bg-white/10" />
          </div>
          <div className="h-[130px] w-full rounded-card border border-white/15 bg-white/[0.06] p-5 lg:absolute lg:bottom-0 lg:left-1/2 lg:h-[250px] lg:w-[328px] lg:-translate-x-1/2 lg:rounded-b-none lg:border-b-0">
            <Skeleton className="h-4 w-28 bg-white/15" />
            <Skeleton className="mt-8 h-4 w-full bg-white/10" />
            <Skeleton className="mt-2 h-4 w-3/4 bg-white/10" />
          </div>
          <div className="flex gap-2.5 lg:absolute lg:bottom-[14px] lg:right-9">
            <Skeleton className="h-10 w-24 bg-white/15" />
            <Skeleton className="h-10 w-32 bg-primary/40" />
            <Skeleton className="h-10 w-28 bg-white/15" />
          </div>
        </div>
      </section>

      <div className="mx-auto mt-5 max-w-[1440px] space-y-5 px-4 sm:px-6 lg:px-5">
        <div className="mx-auto max-w-[1400px] lg:px-4">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr))]">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[184px] w-full rounded-card" />
            ))}
          </div>
        </div>

        <div className="mx-auto max-w-[1400px] rounded-card border border-border bg-surface p-4">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <CardSkeleton rows={6} label="Loading cash flow" />
            <CardSkeleton rows={5} label="Loading salary partition" />
            <CardSkeleton rows={4} label="Loading recent activity" />
            <CardSkeleton rows={3} label="Loading wallets" />
          </div>
        </div>
      </div>
    </div>
  );
}
