"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { normalizeError } from "@/lib/api/error-normalizer";

export default function AuthGroupError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="py-2">
      <DialogPrimitive.Title className="sr-only">Authentication error</DialogPrimitive.Title>
      <DialogPrimitive.Description className="sr-only">
        An error occurred while loading the authentication dialog
      </DialogPrimitive.Description>
      <ErrorState error={normalizeError(error)} onRetry={reset} />
    </div>
  );
}
