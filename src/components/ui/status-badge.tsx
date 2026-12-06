import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { humanizeEnumLabel } from "@/lib/api/formatters";

export type SemanticStatus =
  | "success"
  | "approved"
  | "active"
  | "available"
  | "pending"
  | "pending_review"
  | "processing"
  | "retrying"
  | "paused"
  | "not_started"
  | "in_progress"
  | "action_required"
  | "reverification_required"
  | "partially_completed"
  | "failed"
  | "rejected"
  | "unavailable"
  | "reversed"
  | "skipped"
  | "unknown";

interface StatusConfig {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const STATUS_MAP: Record<SemanticStatus, StatusConfig> = {
  success: { label: "Success", classes: "bg-status-successBg text-status-success", Icon: CheckCircle2 },
  approved: { label: "Approved", classes: "bg-status-successBg text-status-success", Icon: CheckCircle2 },
  active: { label: "Active", classes: "bg-status-successBg text-status-success", Icon: CheckCircle2 },
  available: { label: "Available", classes: "bg-status-successBg text-status-success", Icon: CheckCircle2 },
  pending: { label: "Pending", classes: "bg-status-warningBg text-status-warning", Icon: Clock },
  pending_review: { label: "Pending Review", classes: "bg-status-warningBg text-status-warning", Icon: Clock },
  processing: { label: "Processing", classes: "bg-status-infoBg text-status-info", Icon: RefreshCw },
  retrying: { label: "Retrying", classes: "bg-status-infoBg text-status-info", Icon: RefreshCw },
  paused: { label: "Paused", classes: "bg-status-neutralBg text-status-neutral", Icon: PauseCircle },
  not_started: { label: "Not Started", classes: "bg-status-neutralBg text-status-neutral", Icon: Clock },
  in_progress: { label: "In Progress", classes: "bg-status-infoBg text-status-info", Icon: RefreshCw },
  action_required: { label: "Action Required", classes: "bg-status-warningBg text-status-warning", Icon: AlertTriangle },
  reverification_required: {
    label: "Re-verification Required",
    classes: "bg-status-warningBg text-status-warning",
    Icon: ShieldAlert,
  },
  partially_completed: {
    label: "Partially Completed",
    classes: "bg-status-warningBg text-status-warning",
    Icon: AlertTriangle,
  },
  failed: { label: "Failed", classes: "bg-status-errorBg text-status-error", Icon: XCircle },
  rejected: { label: "Rejected", classes: "bg-status-errorBg text-status-error", Icon: XCircle },
  unavailable: { label: "Unavailable", classes: "bg-status-errorBg text-status-error", Icon: XCircle },
  reversed: { label: "Reversed", classes: "bg-status-neutralBg text-text-primary", Icon: RotateCcw },
  skipped: { label: "Skipped", classes: "bg-status-warningBg text-status-warning", Icon: AlertTriangle },
  unknown: { label: "Unknown", classes: "bg-status-neutralBg text-status-neutral", Icon: Clock },
};

export function normalizeStatusKey(raw: string): SemanticStatus {
  const key = raw.toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (key in STATUS_MAP) {
    return key as SemanticStatus;
  }
  if (key === "completed") return "success";
  if (key === "partial") return "partially_completed";
  if (key === "verified") return "approved";
  if (key === "not_issued") return "not_started";
  return "unknown";
}

export function StatusBadge({
  status,
  labelOverride,
  className,
}: {
  status: string | null | undefined;
  labelOverride?: string;
  className?: string;
}) {
  const safeStatus = typeof status === "string" ? status : "";
  const normalized = normalizeStatusKey(safeStatus);
  const { label, classes, Icon } = STATUS_MAP[normalized];
  const displayLabel =
    labelOverride ??
    (normalized === "unknown" ? humanizeEnumLabel(safeStatus, "Unknown") : label);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-badge",
        classes,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{displayLabel}</span>
    </span>
  );
}
