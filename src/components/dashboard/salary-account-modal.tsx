"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FlaskConical, Share2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { AlertBanner } from "@/components/ui/alert-banner";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys } from "@/lib/api/hooks";
import { toKobo } from "@/lib/money/kobo";
import { SalaryAccountSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type SalaryAccountData = z.infer<typeof SalaryAccountSchema>;

export function SalaryAccountModal({
  open,
  onOpenChange,
  salaryAccount,
  kycApproved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salaryAccount?: SalaryAccountData | null;
  kycApproved: boolean;
}) {
  const queryClient = useQueryClient();
  const [copied, setCopied] = React.useState(false);
  const [sharedMessage, setSharedMessage] = React.useState<string | null>(null);

  const [identityMethod, setIdentityMethod] = React.useState<"bvn" | "nin">("bvn");
  const [identityNumber, setIdentityNumber] = React.useState("");

  const [simAmount, setSimAmount] = React.useState("");
  const [simSender, setSimSender] = React.useState("Talent Nation Payroll");
  const [simNarration, setSimNarration] = React.useState("Monthly salary credit");
  const [simIdempotencyKey, setSimIdempotencyKey] = React.useState("");
  const [simSuccess, setSimSuccess] = React.useState<string | null>(null);
  const [errorBanner, setErrorBanner] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  React.useEffect(() => {
    if (open) {
      setSimIdempotencyKey(crypto.randomUUID());
      setErrorBanner(null);
      setSimSuccess(null);
      setSharedMessage(null);
    }
  }, [open]);

  const addIdentityMutation = useMutation({
    mutationFn: () =>
      apiRequest("/salary-account/identity", {
        method: "POST",
        body: JSON.stringify({ method: identityMethod, idNumber: identityNumber.trim() }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.salaryAccount });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
    },
    onError: (err) => setErrorBanner(normalizeError(err)),
  });

  const simulateCreditMutation = useMutation({
    mutationFn: () =>
      apiRequest("/salary-account/simulate-credit", {
        method: "POST",
        idempotencyKey: simIdempotencyKey,
        body: JSON.stringify({
          amount: toKobo(simAmount),
          senderName: simSender.trim() || undefined,
          narration: simNarration.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setSimSuccess("Sandbox salary credit submitted. Refreshing balances and split activity.");
      setSimIdempotencyKey(crypto.randomUUID());
      void queryClient.invalidateQueries({ queryKey: queryKeys.salaryAccount });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["split-runs"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
    },
    onError: (err) => setErrorBanner(normalizeError(err)),
  });

  const handleCopy = async () => {
    if (!salaryAccount?.accountNumber) return;
    const text = `${salaryAccount.accountName ?? "PaySplit User"} | ${salaryAccount.accountNumber} | ${salaryAccount.bankName ?? ""}`;
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!salaryAccount?.accountNumber) return;
    const text = `PaySplit Salary Account\nAccount Name: ${salaryAccount.accountName ?? ""}\nAccount Number: ${salaryAccount.accountNumber}\nBank: ${salaryAccount.bankName ?? ""}`;
    if (navigator.share) {
      await navigator.share({ title: "PaySplit Salary Account", text }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setSharedMessage("Salary account details copied for sharing with your payroll team.");
  };

  const status = (salaryAccount?.status ?? "not_issued").toLowerCase();
  const isActive = status === "active" && Boolean(salaryAccount?.accountNumber);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Dedicated Salary Account"
        description="Share this virtual account with your employer or payroll department to receive your salary."
      >
        {errorBanner ? (
          <AlertBanner
            tone="error"
            title={errorBanner.title}
            description={errorBanner.message}
            className="mb-4"
          />
        ) : null}

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-label text-text-secondary">Provisioning Status</span>
            <StatusBadge status={status} />
          </div>

          {isActive ? (
            <div className="space-y-3 rounded-card border border-border bg-background p-4">
              <div>
                <p className="text-caption text-text-secondary">Account Number</p>
                <p className="text-kpi tabular-nums text-text-primary">
                  {salaryAccount?.accountNumber}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-caption text-text-secondary">Account Name</p>
                  <p className="text-card-title text-text-primary">
                    {salaryAccount?.accountName ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-caption text-text-secondary">Bank Name</p>
                  <p className="text-card-title text-text-primary">
                    {salaryAccount?.bankName ?? "—"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copied ? "Copied" : "Copy Details"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => void handleShare()}>
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Share with Payroll
                </Button>
              </div>
              {sharedMessage ? (
                <p role="status" className="text-caption text-status-success">
                  {sharedMessage}
                </p>
              ) : null}
            </div>
          ) : (
            <AlertBanner
              tone={status === "failed" ? "error" : "info"}
              title={
                status === "pending"
                  ? "Salary account provisioning in progress"
                  : status === "failed"
                    ? "Salary account provisioning failed"
                    : "Salary account not issued yet"
              }
              description={
                salaryAccount?.failureReason ??
                (kycApproved
                  ? "Your dedicated virtual salary account is being provisioned with our banking partner. Check back shortly."
                  : "Complete KYC verification to provision your dedicated virtual salary collection account.")
              }
              action={
                !kycApproved ? (
                  <Button asChild size="sm">
                    <Link href="/onboarding/kyc" onClick={() => onOpenChange(false)}>
                      Complete KYC
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          )}

          {salaryAccount?.actionRequired === "add_bvn_or_nin" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setErrorBanner(null);
                addIdentityMutation.mutate();
              }}
              className="space-y-3 rounded-card border border-amber-200 bg-status-warningBg/50 p-4"
            >
              <p className="text-label font-semibold text-text-primary">
                Add BVN or NIN to issue your Nigerian virtual account
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={identityMethod === "bvn" ? "dark" : "outline"}
                  onClick={() => setIdentityMethod("bvn")}
                >
                  BVN
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={identityMethod === "nin" ? "dark" : "outline"}
                  onClick={() => setIdentityMethod("nin")}
                >
                  NIN
                </Button>
              </div>
              <Input
                inputMode="numeric"
                maxLength={11}
                placeholder={`Enter 11-digit ${identityMethod.toUpperCase()}`}
                value={identityNumber}
                onChange={(e) => setIdentityNumber(e.target.value.replace(/\D/g, ""))}
              />
              <Button type="submit" size="sm" loading={addIdentityMutation.isPending} loadingText="Submitting…">
                Submit {identityMethod.toUpperCase()} &amp; Retry Provisioning
              </Button>
            </form>
          ) : null}

          {isActive ? (
            <div className="space-y-3 rounded-card border border-dashed border-sky-300 bg-primary-tint/40 p-4">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-primary-text" aria-hidden="true" />
                <h3 className="text-label font-semibold text-text-primary">
                  Sandbox: Simulate Salary Credit (Dev/Demo)
                </h3>
              </div>
              <p className="text-caption text-text-secondary">
                Triggers a simulated incoming salary event in the sandbox environment.
              </p>
              {simSuccess ? (
                <AlertBanner tone="success" title="Simulated credit sent" description={simSuccess} />
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <Field id="sim-amount" label="Amount (₦)">
                  {({ id }) => (
                    <Input
                      id={id}
                      inputMode="decimal"
                      placeholder="e.g., 200000"
                      value={simAmount}
                      onChange={(e) => setSimAmount(e.target.value)}
                    />
                  )}
                </Field>
                <Field id="sim-sender" label="Sender Name">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={simSender}
                      onChange={(e) => setSimSender(e.target.value)}
                    />
                  )}
                </Field>
              </div>
              <Field id="sim-narration" label="Narration">
                {({ id }) => (
                  <Input
                    id={id}
                    value={simNarration}
                    onChange={(e) => setSimNarration(e.target.value)}
                  />
                )}
              </Field>
              <Button
                size="sm"
                variant="dark"
                loading={simulateCreditMutation.isPending}
                loadingText="Simulating…"
                onClick={() => {
                  setErrorBanner(null);
                  setSimSuccess(null);
                  try {
                    if (toKobo(simAmount) <= 0) {
                      setErrorBanner({
                        kind: "client",
                        title: "Invalid amount",
                        message: "Enter a positive Naira amount to simulate salary.",
                      });
                      return;
                    }
                  } catch {
                    setErrorBanner({
                      kind: "client",
                      title: "Invalid amount",
                      message: "Enter a positive Naira amount to simulate salary.",
                    });
                    return;
                  }
                  simulateCreditMutation.mutate();
                }}
              >
                Sandbox: Simulate salary
              </Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
