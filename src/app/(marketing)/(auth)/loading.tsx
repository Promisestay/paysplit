import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Skeleton } from "@/components/ui/skeleton";

export default function AuthLoading() {
  return (
    <div aria-busy="true" aria-label="Loading authentication" className="space-y-4 py-4">
      <DialogPrimitive.Title className="sr-only">Authentication</DialogPrimitive.Title>
      <DialogPrimitive.Description className="sr-only">
        Loading authentication dialog
      </DialogPrimitive.Description>
      <div className="flex flex-col items-center space-y-2">
        <Skeleton className="h-8 w-8 rounded-full" />
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
