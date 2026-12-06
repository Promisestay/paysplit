import { Skeleton } from "@/components/ui/skeleton";

export default function LandingLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading PaySplit"
      className="landing-hero-bg min-h-screen text-white lg:h-[100svh] lg:min-h-[640px] lg:max-h-[1000px] lg:overflow-hidden"
    >
      <div className="mx-auto flex h-24 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Skeleton className="h-8 w-32 bg-white/10" />
        <div className="hidden gap-8 md:flex">
          <Skeleton className="h-4 w-24 bg-white/10" />
          <Skeleton className="h-4 w-12 bg-white/10" />
          <Skeleton className="h-4 w-16 bg-white/10" />
        </div>
        <div className="flex gap-3">
          <Skeleton className="h-10 w-20 bg-white/10" />
          <Skeleton className="h-10 w-28 bg-primary/40" />
        </div>
      </div>
      <div className="mx-auto grid max-w-[1440px] gap-8 px-5 pt-16 sm:px-8 lg:grid-cols-2 lg:px-12 lg:pt-24">
        <div className="space-y-5">
          <Skeleton className="h-12 w-3/4 bg-white/10" />
          <Skeleton className="h-12 w-2/3 bg-white/10" />
          <Skeleton className="h-12 w-1/2 bg-white/10" />
          <div className="flex gap-3 pt-4">
            <Skeleton className="h-14 w-44 bg-white/10" />
            <Skeleton className="h-14 w-44 bg-white/10" />
          </div>
        </div>
        <Skeleton className="hidden h-[420px] w-full rounded-card bg-white/5 lg:block" />
      </div>
    </div>
  );
}
