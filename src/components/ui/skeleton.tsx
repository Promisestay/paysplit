"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { useSlowLoading } from "@/lib/hooks/use-slow-loading";
import { cn } from "@/lib/utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse motion-reduce:animate-none rounded-control bg-slate-200/80", className)}
    />
  );
}

export function CardSkeleton({
  rows = 3,
  label = "Loading content",
  className,
}: {
  rows?: number;
  label?: string;
  className?: string;
}) {
  const isSlow = useSlowLoading(true);

  return (
    <div
      aria-busy="true"
      aria-label={label}
      className={cn("space-y-3 rounded-card border border-border bg-surface p-5 shadow-card", className)}
    >
      <div className="flex min-h-[20px] items-center justify-between gap-3">
        <Skeleton className="h-4 w-1/3" />
        {isSlow ? (
          <span className="inline-flex items-center gap-1.5 text-caption font-medium text-text-secondary">
            <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Still working, this is taking longer than usual
          </span>
        ) : null}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function SlowLoadingSlot({
  isPending,
  className,
}: {
  isPending: boolean;
  className?: string;
}) {
  const isSlow = useSlowLoading(isPending);
  if (!isSlow) return null;
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-control border border-sky-200 bg-primary-tint/50 px-3 py-2 text-caption font-medium text-primary-text",
        className,
      )}
    >
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span>Still working, this is taking longer than usual</span>
    </div>
  );
}
