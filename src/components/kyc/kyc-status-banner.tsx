"use client";

import Link from "next/link";
import { Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { isKycApproved, normalizeKycStatusLabel } from "@/lib/utils/mask";

const STATUS_GUIDANCE: Record<string, { message: string; ctaLabel: string }> = {
  not_started: {
    message:
      "Complete your profile and identity verification to unlock rule activation, Run Now splits, Beneficiary payouts, and Wallet-to-salary moves.",
    ctaLabel: "Start KYC",
  },
  in_progress: {
    message:
      "You have started verification. Resume where you left off to unlock your dedicated salary account and financial actions.",
    ctaLabel: "Resume KYC",
  },
  pending_review: {
    message:
      "Your verification is under review. Restricted actions (activating rules, Run Now, payouts, and Wallet moves) remain locked until approved.",
    ctaLabel: "View KYC Status",
  },
  pending: {
    message:
      "Your verification is under review. Restricted actions remain locked until final approval is confirmed.",
    ctaLabel: "View KYC Status",
  },
  action_required: {
    message:
      "Additional information or a clearer capture is needed before verification can be approved.",
    ctaLabel: "Fix & Resume KYC",
  },
  rejected: {
    message:
      "Your previous verification attempt could not be approved. Review the reason and submit corrected details.",
    ctaLabel: "Retry Verification",
  },
  reverification_required: {
    message:
      "Re-verification is required before financial actions can continue.",
    ctaLabel: "Complete Re-verification",
  },
  re_verification_required: {
    message:
      "Re-verification is required before financial actions can continue.",
    ctaLabel: "Complete Re-verification",
  },
};

export function KycStatusBanner({
  status,
  reason,
  className,
}: {
  status: string;
  reason?: string | null;
  className?: string;
}) {
  if (isKycApproved(status)) {
    return null;
  }

  const key = status.toLowerCase().trim().replace(/[\s-]+/g, "_");
  const info = STATUS_GUIDANCE[key] ?? STATUS_GUIDANCE.not_started!;
  const isRejectedOrAction = key === "rejected" || key === "action_required" || key === "reverification_required" || key === "re_verification_required";

  return (
    <div
      role="region"
      aria-label="Verification status and eligibility"
      className={`flex flex-col gap-3 rounded-card border p-4 sm:flex-row sm:items-center sm:justify-between ${
        isRejectedOrAction
          ? "border-red-200 bg-red-50/70"
          : "border-sky-200 bg-primary-tint/70"
      } ${className ?? ""}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-surface text-primary-text shadow-sm">
          {isRejectedOrAction ? (
            <ShieldAlert className="h-5 w-5 text-status-error" aria-hidden="true" />
          ) : (
            <Lock className="h-5 w-5 text-primary-text" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-card-title text-text-primary">
              Verification &amp; Financial Eligibility
            </span>
            <StatusBadge status={key} labelOverride={normalizeKycStatusLabel(status)} />
          </div>
          <p className="text-caption text-text-secondary">
            {reason ? `${reason} ` : ""}
            {info.message}
          </p>
        </div>
      </div>
      <Button asChild size="sm" className="shrink-0">
        <Link href="/onboarding/kyc">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {info.ctaLabel}
        </Link>
      </Button>
    </div>
  );
}
