"use client";

import Link from "next/link";
import { ArrowRight, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { OnboardingBannerState } from "@/lib/hooks/use-salary-baseline";

export function DashboardOnboardingBanner({
  banner,
  kycLabel,
  onContinueSetup,
}: {
  banner: OnboardingBannerState;
  kycLabel: string;
  onContinueSetup: () => void;
}) {
  if (!banner.showBanner) return null;

  return (
    <div className="mx-auto max-w-[1400px] rounded-card border border-border bg-surface p-4">
      <div
        role="region"
        aria-label="Onboarding status"
        className="flex flex-col gap-4 rounded-card border border-sky-200 bg-primary-tint/60 px-6 py-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-sky-200 bg-surface text-primary-text shadow-card">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-body-lg font-medium text-primary-text">{banner.title}</h2>
              {banner.showKycStatusBadge ? (
                <StatusBadge status={banner.kycKey} labelOverride={kycLabel} />
              ) : null}
            </div>
            <p className="text-body text-text-secondary">{banner.description}</p>
          </div>
        </div>
        {banner.opensSetupModal ? (
          <Button size="lg" className="shrink-0" onClick={onContinueSetup}>
            {banner.ctaLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button asChild size="lg" className="shrink-0">
            <Link href={banner.ctaHref ?? "/onboarding/kyc"}>
              {banner.ctaLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
