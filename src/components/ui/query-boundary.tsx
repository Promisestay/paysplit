"use client";

import * as React from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { CardSkeleton, SlowLoadingSlot } from "@/components/ui/skeleton";
import { ErrorState, type NormalizedErrorInfo } from "@/components/ui/error-state";
import { normalizeError } from "@/lib/api/error-normalizer";

export function QueryBoundary<TData>({
  query,
  loadingFallback,
  loadingLabel = "Loading section",
  isEmpty,
  emptyFallback,
  children,
}: {
  query: UseQueryResult<TData, unknown>;
  loadingFallback?: React.ReactNode;
  loadingLabel?: string;
  isEmpty?: (data: TData) => boolean;
  emptyFallback?: React.ReactNode;
  children: (data: TData) => React.ReactNode;
}) {
  if (query.isPending || query.data === undefined) {
    if (loadingFallback) {
      return (
        <div aria-busy="true" aria-label={loadingLabel} className="relative space-y-2">
          <SlowLoadingSlot isPending={query.isPending} />
          {loadingFallback}
        </div>
      );
    }
    return <CardSkeleton label={loadingLabel} />;
  }

  if (query.isError) {
    const normalized: NormalizedErrorInfo = normalizeError(query.error);
    return <ErrorState error={normalized} onRetry={() => void query.refetch()} />;
  }

  if (isEmpty && isEmpty(query.data) && emptyFallback) {
    return <>{emptyFallback}</>;
  }

  return <>{children(query.data)}</>;
}
