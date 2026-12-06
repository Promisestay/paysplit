import { AlertCircle, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export type ErrorKind = "network" | "client" | "server" | "provider";

export interface NormalizedErrorInfo {
  kind: ErrorKind;
  statusCode?: number;
  code?: string;
  title: string;
  message: string;
  nextAction?: string;
  fieldErrors?: Record<string, string>;
}

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: NormalizedErrorInfo;
  onRetry?: () => void;
  className?: string;
}) {
  const Icon = error.kind === "network" ? WifiOff : AlertCircle;
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-card border border-red-200 bg-red-50/70 px-6 py-8 text-center",
        className,
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-status-errorBg text-status-error">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-card-title text-text-primary">{error.title}</h3>
      <p className="mt-1 max-w-md text-caption text-text-secondary">{error.message}</p>
      {error.nextAction ? (
        <p className="mt-1 max-w-md text-label text-text-primary">{error.nextAction}</p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </div>
  );
}
