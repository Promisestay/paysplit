"use client";

import * as React from "react";
import { ErrorState } from "@/components/ui/error-state";
import { normalizeError } from "@/lib/api/error-normalizer";

export default function AppGroupError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-container px-4 py-12 sm:px-6">
      <ErrorState error={normalizeError(error)} onRetry={reset} />
    </div>
  );
}
