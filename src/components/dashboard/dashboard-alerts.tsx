"use client";

import { z } from "zod";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/alert-banner";
import { SalaryAccountSchema } from "@/lib/api/schemas/common";
import { formatUtcDateLabel } from "@/lib/money/dates";

type SalaryAccountData = z.infer<typeof SalaryAccountSchema>;

export function DashboardAlerts({
  salaryAccount,
  showBelowHalfNotice,
  salaryAwaited,
  nextExpectedDate,
  canRunNow,
  onOpenAccountDetails,
  onOpenRunNow,
}: {
  salaryAccount?: SalaryAccountData | null;
  showBelowHalfNotice: boolean;
  salaryAwaited: boolean;
  nextExpectedDate: Date | null;
  canRunNow: boolean;
  onOpenAccountDetails: () => void;
  onOpenRunNow: () => void;
}) {
  return (
    <>
      {salaryAccount?.status === "pending" ? (
        <div className="mx-auto max-w-[1400px]">
          <AlertBanner
            tone="warning"
            title="Salary account provisioning pending"
            description="Your dedicated virtual salary collection account is currently being created. Account numbers appear once active."
            action={
              <Button variant="outline" size="sm" onClick={onOpenAccountDetails}>
                View Details
              </Button>
            }
          />
        </div>
      ) : null}

      {salaryAccount?.status === "failed" || salaryAccount?.actionRequired === "add_bvn_or_nin" ? (
        <div className="mx-auto max-w-[1400px]">
          <AlertBanner
            tone="error"
            title="Salary account requires attention"
            description={
              salaryAccount.actionRequired === "add_bvn_or_nin"
                ? "Add your BVN or NIN to complete virtual salary account provisioning."
                : salaryAccount.failureReason ??
                  "We could not provision your salary account automatically."
            }
            action={
              <Button size="sm" onClick={onOpenAccountDetails}>
                Resolve Account Issue
              </Button>
            }
          />
        </div>
      ) : null}

      {showBelowHalfNotice ? (
        <div className="mx-auto max-w-[1400px]">
          <AlertBanner
            tone="info"
            title="Automatic split did not run"
            description="This credit was below half of your expected monthly salary, so it was not split automatically. Use Run Now."
            action={
              canRunNow ? (
                <Button size="sm" onClick={onOpenRunNow}>
                  Run Now
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {salaryAwaited && nextExpectedDate ? (
        <div className="mx-auto max-w-[1400px]">
          <AlertBanner
            tone="warning"
            title="Salary still awaited"
            description={`Your expected salary date (${formatUtcDateLabel(nextExpectedDate)}) has passed for this cycle with no confirmed salary credit yet.`}
          />
        </div>
      ) : null}
    </>
  );
}
