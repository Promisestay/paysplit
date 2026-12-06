import * as React from "react";
import type { Metadata } from "next";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { SignupModalContent } from "@/components/auth/signup-modal-content";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Create Account",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SignupPage() {
  return (
    <React.Suspense
      fallback={
        <div aria-busy="true" className="space-y-4 py-4">
          <DialogPrimitive.Title className="sr-only">Create a PaySplit account</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Loading registration form
          </DialogPrimitive.Description>
          <Skeleton className="mx-auto h-8 w-8 rounded-full" />
          <Skeleton className="mx-auto h-7 w-44" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      }
    >
      <SignupModalContent />
    </React.Suspense>
  );
}
