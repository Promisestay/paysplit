import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Tone = "info" | "warning" | "error" | "success";

const TONE_STYLES: Record<Tone, { wrap: string; Icon: React.ComponentType<{ className?: string }> }> = {
  info: { wrap: "border-sky-200 bg-primary-tint text-text-primary", Icon: Info },
  warning: { wrap: "border-amber-200 bg-status-warningBg/70 text-text-primary", Icon: AlertTriangle },
  error: { wrap: "border-red-200 bg-status-errorBg/70 text-text-primary", Icon: AlertCircle },
  success: { wrap: "border-emerald-200 bg-status-successBg/70 text-text-primary", Icon: CheckCircle2 },
};

export function AlertBanner({
  tone = "info",
  title,
  description,
  action,
  className,
}: {
  tone?: Tone;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const { wrap, Icon } = TONE_STYLES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live="polite"
      className={cn(
        "flex flex-col gap-3 rounded-card border p-4 sm:flex-row sm:items-center sm:justify-between",
        wrap,
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-card-title">{title}</p>
          {description ? <p className="text-caption text-text-secondary">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
