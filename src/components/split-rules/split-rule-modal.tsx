"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CheckCircle2, Lock, PauseCircle, Wallet } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertBanner } from "@/components/ui/alert-banner";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useBeneficiaries, useSplitRules, useWallets } from "@/lib/api/hooks";
import { useSalaryBaseline } from "@/lib/hooks/use-salary-baseline";
import { formatNgn, koboToNairaString, percentageOfSalaryKobo, toKobo } from "@/lib/money/kobo";
import { computeTotalPercentageBps, simulateSplitExecution, type SplitRuleInput } from "@/lib/money/split-engine";
import { SplitRuleSchema } from "@/lib/api/schemas/common";
import { cn } from "@/lib/utils/cn";
import { z } from "zod";

type SplitRuleData = z.infer<typeof SplitRuleSchema>;

export function SplitRuleModal({
  open,
  onOpenChange,
  rule,
  preselectedType,
  preselectedDestinationId,
  kycApproved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rule?: SplitRuleData | null;
  preselectedType?: "wallet" | "beneficiary";
  preselectedDestinationId?: string;
  kycApproved: boolean;
}) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(rule?.id);

  const walletsQuery = useWallets();
  const beneficiariesQuery = useBeneficiaries({ limit: 100 });
  const existingRulesQuery = useSplitRules({ limit: 100 });
  const baseline = useSalaryBaseline();

  const [step, setStep] = React.useState<"form" | "review">("form");
  const [name, setName] = React.useState("");
  const [priority, setPriority] = React.useState(10);
  const [destinationType, setDestinationType] = React.useState<"wallet" | "beneficiary">("wallet");
  const [destinationId, setDestinationId] = React.useState("");
  const [method, setMethod] = React.useState<"fixed" | "percentage">("fixed");
  const [valueInput, setValueInput] = React.useState("");
  const [previewSalaryInput, setPreviewSalaryInput] = React.useState("");
  const [hasEditedPreview, setHasEditedPreview] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  const existingRuleByDestination = React.useMemo(() => {
    const map = new Map<string, SplitRuleData>();
    for (const r of existingRulesQuery.data?.items ?? []) {
      const destId = r.walletId ?? r.beneficiaryId ?? r.destinationId;
      if (destId) map.set(`${r.destinationType}:${destId}`, r);
    }
    return map;
  }, [existingRulesQuery.data?.items]);

  React.useEffect(() => {
    if (!open) {
      setHasEditedPreview(false);
      return;
    }
    setStep("form");
    setValidationError(null);
    setServerError(null);

    if (rule) {
      setName(rule.name);
      setPriority(Math.min(10, Math.max(1, Math.round(rule.priority))));
      setDestinationType(rule.destinationType);
      setDestinationId(rule.walletId ?? rule.beneficiaryId ?? rule.destinationId ?? "");
      setMethod(rule.method);
      setValueInput(
        rule.method === "fixed" ? koboToNairaString(rule.value) : String(rule.value),
      );
    } else {
      setName("");
      setPriority(10);
      setDestinationType(preselectedType ?? "wallet");
      setDestinationId(preselectedDestinationId ?? "");
      setMethod("fixed");
      setValueInput("");
    }
  }, [open, rule, preselectedType, preselectedDestinationId]);

  React.useEffect(() => {
    if (!open || hasEditedPreview) return;
    if (baseline.baselineKobo !== null && baseline.baselineKobo > 0) {
      setPreviewSalaryInput(koboToNairaString(baseline.baselineKobo));
    } else {
      setPreviewSalaryInput("");
    }
  }, [open, hasEditedPreview, baseline.baselineKobo]);

  const wallets = React.useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const beneficiaries = React.useMemo(
    () => beneficiariesQuery.data?.items ?? [],
    [beneficiariesQuery.data?.items],
  );

  const destinationLabel = React.useMemo(() => {
    if (destinationType === "wallet") {
      return wallets.find((w) => w.id === destinationId)?.name ?? "Selected Wallet";
    }
    const ben = beneficiaries.find((b) => b.id === destinationId);
    return ben ? `${ben.accountName ?? ben.name ?? "Beneficiary"} (${ben.bankName ?? ""})` : "Selected Beneficiary";
  }, [destinationType, destinationId, wallets, beneficiaries]);

  const previewSalaryKobo = React.useMemo(() => {
    try {
      const k = toKobo(previewSalaryInput || "0");
      return k > 0 ? k : 0;
    } catch {
      return 0;
    }
  }, [previewSalaryInput]);

  const parsedValueNumber = React.useMemo(() => {
    if (!valueInput.trim()) return 0;
    if (method === "fixed") {
      try {
        return toKobo(valueInput);
      } catch {
        return NaN;
      }
    }
    return Number(valueInput);
  }, [valueInput, method]);

  const previewSimulation = React.useMemo(() => {
    const otherRules: SplitRuleInput[] = (existingRulesQuery.data?.items ?? [])
      .filter((r) => r.id !== rule?.id)
      .map((r) => ({
        id: r.id,
        name: r.name,
        destinationType: r.destinationType,
        destinationId: r.walletId ?? r.beneficiaryId ?? r.destinationId ?? "",
        destinationName: r.destinationName ?? r.name,
        method: r.method,
        value: r.value,
        priority: r.priority,
        status: r.status,
        createdAt: r.createdAt ?? new Date().toISOString(),
      }));

    if (destinationId && Number.isFinite(parsedValueNumber) && parsedValueNumber > 0) {
      otherRules.push({
        id: rule?.id ?? "draft-preview",
        name: name || "New Rule",
        destinationType,
        destinationId,
        destinationName: destinationLabel,
        method,
        value: parsedValueNumber,
        priority,
        status: "active",
        createdAt: rule?.createdAt ?? new Date().toISOString(),
      });
    }

    return simulateSplitExecution({
      rules: otherRules,
      originalSalaryKobo: previewSalaryKobo,
    });
  }, [
    existingRulesQuery.data?.items,
    rule,
    destinationId,
    parsedValueNumber,
    name,
    destinationType,
    destinationLabel,
    method,
    priority,
    previewSalaryKobo,
  ]);

  const totalPctBps = React.useMemo(() => {
    const baseRules = (existingRulesQuery.data?.items ?? [])
      .filter((r) => r.id !== rule?.id)
      .map((r) => ({ method: r.method, value: r.value, status: r.status }));
    if (method === "percentage" && Number.isFinite(parsedValueNumber) && parsedValueNumber > 0) {
      baseRules.push({ method: "percentage", value: parsedValueNumber, status: "active" });
    }
    try {
      return computeTotalPercentageBps(baseRules);
    } catch {
      return 10001;
    }
  }, [existingRulesQuery.data?.items, rule?.id, method, parsedValueNumber]);

  const mutation = useMutation({
    mutationFn: async (targetStatus: "active" | "paused") => {
      const payload = {
        name: name.trim(),
        priority,
        destinationType,
        walletId: destinationType === "wallet" ? destinationId : undefined,
        beneficiaryId: destinationType === "beneficiary" ? destinationId : undefined,
        method,
        value: parsedValueNumber,
        status: targetStatus,
      };

      if (isEdit && rule) {
        return apiRequest(`/split-rules/${rule.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }

      return apiRequest("/split-rules", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitRulesSummary });
      if (rule?.id) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.splitRuleDetail(rule.id) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      onOpenChange(false);
    },
    onError: (err) => setServerError(normalizeError(err)),
  });

  const validateForm = (): boolean => {
    setValidationError(null);
    if (!name.trim()) {
      setValidationError("Rule name is required.");
      return false;
    }
    if (!destinationId) {
      setValidationError("Please select a destination.");
      return false;
    }
    const existingForDest = existingRuleByDestination.get(`${destinationType}:${destinationId}`);
    if (!isEdit && existingForDest) {
      setValidationError(
        `This destination already has a split rule ("${existingForDest.name}"). Reconfigure that rule instead of creating a second one.`,
      );
      return false;
    }
    if (!Number.isFinite(parsedValueNumber) || parsedValueNumber <= 0) {
      setValidationError("Enter a positive allocation value.");
      return false;
    }
    if (method === "percentage") {
      if (parsedValueNumber <= 0 || parsedValueNumber > 100) {
        setValidationError("Percentage must be greater than 0 and at most 100.");
        return false;
      }
      if (totalPctBps > 10000) {
        setValidationError("Total active percentage rules cannot exceed 100% of salary.");
        return false;
      }
    }
    if (priority < 1 || priority > 10) {
      setValidationError("Priority must be between 1 and 10.");
      return false;
    }
    return true;
  };

  const projectedRuleKobo =
    method === "fixed"
      ? Number.isFinite(parsedValueNumber)
        ? parsedValueNumber
        : 0
      : Number.isFinite(parsedValueNumber) && parsedValueNumber > 0 && parsedValueNumber <= 100
        ? percentageOfSalaryKobo(previewSalaryKobo, parsedValueNumber)
        : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEdit ? "Reconfigure Split Rule" : step === "form" ? "Create Split Rule" : "Review & Confirm Rule"}
        description={
          step === "form"
            ? "Each Wallet or Beneficiary can have at most one split rule. Priority 1 runs first."
            : "Review your rule instruction before saving."
        }
        className="max-w-xl"
      >
        {serverError ? (
          <AlertBanner
            tone="error"
            title={serverError.title}
            description={serverError.message}
            className="mb-4"
          />
        ) : null}

        {validationError ? (
          <AlertBanner tone="error" title="Check rule details" description={validationError} className="mb-4" />
        ) : null}

        {step === "form" ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <Field id="rule-name" label="Rule Name" required>
                  {({ id }) => (
                    <Input
                      id={id}
                      maxLength={80}
                      placeholder="e.g., Monthly Emergency Save"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  )}
                </Field>
              </div>
              <div className="sm:col-span-5">
                <Field id="rule-priority" label="Priority (1 highest - 10)" required>
                  {({ id }) => (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Decrease priority number (higher precedence)"
                        disabled={priority <= 1}
                        onClick={() => setPriority((p) => Math.max(1, p - 1))}
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Input
                        id={id}
                        type="number"
                        min={1}
                        max={10}
                        value={priority}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) setPriority(Math.min(10, Math.max(1, Math.trunc(v))));
                        }}
                        className="text-center"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Increase priority number (lower precedence)"
                        disabled={priority >= 10}
                        onClick={() => setPriority((p) => Math.min(10, p + 1))}
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </Field>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-label text-text-primary">Destination Type *</span>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isEdit}
                  onClick={() => {
                    setDestinationType("wallet");
                    setDestinationId("");
                  }}
                  className={cn(
                    "flex items-center gap-3 rounded-control border p-3 text-left transition-colors disabled:opacity-60",
                    destinationType === "wallet"
                      ? "border-primary bg-primary-tint/50"
                      : "border-border bg-surface hover:bg-background",
                  )}
                >
                  <Wallet className="h-4 w-4 text-primary-text" aria-hidden="true" />
                  <div>
                    <p className="text-label font-semibold text-text-primary">Move to Wallet</p>
                    <p className="text-caption text-text-secondary">Internal goal-based savings</p>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={isEdit}
                  onClick={() => {
                    setDestinationType("beneficiary");
                    setDestinationId("");
                  }}
                  className={cn(
                    "flex items-center gap-3 rounded-control border p-3 text-left transition-colors disabled:opacity-60",
                    destinationType === "beneficiary"
                      ? "border-primary bg-primary-tint/50"
                      : "border-border bg-surface hover:bg-background",
                  )}
                >
                  <CheckCircle2 className="h-4 w-4 text-text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-label font-semibold text-text-primary">Send to Beneficiary</p>
                    <p className="text-caption text-text-secondary">External bank transfer</p>
                  </div>
                </button>
              </div>
            </div>

            <Field
              id="rule-destination"
              label={destinationType === "wallet" ? "Select Wallet" : "Select Beneficiary"}
              required
              hint="Destinations that already have a rule are disabled."
            >
              {({ id }) => (
                <Select
                  value={destinationId}
                  onValueChange={setDestinationId}
                  disabled={isEdit}
                >
                  <SelectTrigger id={id}>
                    <SelectValue placeholder={`Select ${destinationType}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {destinationType === "wallet"
                      ? wallets.map((w) => {
                          const hasRule =
                            !isEdit && existingRuleByDestination.has(`wallet:${w.id}`);
                          return (
                            <SelectItem key={w.id} value={w.id} disabled={hasRule}>
                              {w.name} ({formatNgn(w.balance ?? 0)})
                              {hasRule ? " — Rule exists" : ""}
                            </SelectItem>
                          );
                        })
                      : beneficiaries.map((b) => {
                          const hasRule =
                            !isEdit && existingRuleByDestination.has(`beneficiary:${b.id}`);
                          return (
                            <SelectItem key={b.id} value={b.id} disabled={hasRule}>
                              {b.accountName ?? b.name ?? b.bankName ?? b.id}
                              {hasRule ? " — Rule exists" : ""}
                            </SelectItem>
                          );
                        })}
                  </SelectContent>
                </Select>
              )}
            </Field>

            <div className="space-y-2">
              <span className="block text-label text-text-primary">
                Allocation Method &amp; Value *
              </span>
              <div className="inline-flex rounded-control border border-border bg-background p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMethod("fixed");
                    setValueInput("");
                  }}
                  className={cn(
                    "rounded-control px-3 py-1.5 text-button-sm",
                    method === "fixed" ? "bg-surface text-text-primary shadow-sm" : "text-text-secondary",
                  )}
                >
                  Fixed amount (₦)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod("percentage");
                    setValueInput("");
                  }}
                  className={cn(
                    "rounded-control px-3 py-1.5 text-button-sm",
                    method === "percentage" ? "bg-surface text-text-primary shadow-sm" : "text-text-secondary",
                  )}
                >
                  Percentage (%)
                </button>
              </div>
              <Input
                aria-label={method === "fixed" ? "Fixed amount in Naira" : "Percentage of salary"}
                inputMode="decimal"
                placeholder={method === "fixed" ? "e.g., 50000" : "e.g., 15"}
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
              />
              {method === "percentage" ? (
                <p className="text-caption text-text-secondary">
                  Calculated from your original confirmed salary, not the remainder after higher-priority rules.
                </p>
              ) : null}
            </div>

            <div className="rounded-card border border-border bg-background p-3.5 text-caption">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-text-primary">
                  Allocation Preview (Estimated, final amounts calculated by the server)
                </span>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="preview-salary" className="text-text-secondary">
                    {baseline.baselineKobo === null
                      ? "Preview with an amount (₦):"
                      : baseline.source === "confirmed"
                        ? "Confirmed salary (₦):"
                        : "Expected salary (₦):"}
                  </label>
                  <input
                    id="preview-salary"
                    inputMode="decimal"
                    placeholder="Enter amount"
                    value={previewSalaryInput}
                    onChange={(e) => {
                      setHasEditedPreview(true);
                      setPreviewSalaryInput(e.target.value);
                    }}
                    className="h-7 w-28 rounded-control border border-border bg-surface px-2 text-right font-medium text-text-primary"
                  />
                </div>
              </div>
              {baseline.baselineKobo === null ? (
                <p className="mb-2 text-caption text-text-secondary">
                  Preview only — salary baseline is not set yet. Enter a test amount above to preview allocations.
                </p>
              ) : null}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-text-secondary">This rule</p>
                  <p className="font-semibold text-primary-text">
                    {method === "fixed" || previewSalaryKobo > 0 ? formatNgn(projectedRuleKobo) : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-text-secondary">Total allocated</p>
                  <p className="font-semibold text-text-primary">
                    {previewSalaryKobo > 0 ? formatNgn(previewSimulation.totalAllocatedKobo) : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-text-secondary">
                    {baseline.source === "confirmed" && !hasEditedPreview
                      ? "Unallocated"
                      : "Projected unallocated (preview)"}
                  </p>
                  <p
                    className={cn(
                      "font-semibold",
                      baseline.source === "confirmed" && !hasEditedPreview
                        ? "text-status-success"
                        : "text-text-primary",
                    )}
                  >
                    {previewSalaryKobo > 0 ? formatNgn(previewSimulation.remainderKobo) : "—"}
                  </p>
                </div>
              </div>
              {totalPctBps > 10000 ? (
                <p className="mt-2 font-medium text-status-error">
                  Active percentage rules exceed 100% ({(totalPctBps / 100).toFixed(2)}%).
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 pt-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                loading={mutation.isPending}
                loadingText="Saving…"
                onClick={() => {
                  if (validateForm()) mutation.mutate("paused");
                }}
              >
                <PauseCircle className="h-4 w-4" aria-hidden="true" />
                Save Paused
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={() => {
                  if (validateForm()) setStep("review");
                }}
              >
                Review &amp; Activate
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2 rounded-card border border-border bg-background p-4 text-caption">
              <div className="flex justify-between">
                <span className="text-text-secondary">Rule Name</span>
                <span className="font-semibold text-text-primary">{name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Destination</span>
                <span className="font-semibold text-text-primary">
                  {destinationLabel} ({destinationType === "wallet" ? "Wallet" : "Beneficiary"})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Method &amp; Value</span>
                <span className="font-semibold text-text-primary">
                  {method === "fixed" ? formatNgn(parsedValueNumber) : `${parsedValueNumber}% of original salary`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Priority</span>
                <span className="font-semibold text-text-primary">
                  Priority {priority} (tie-breaker: earlier created runs first)
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="text-text-secondary">Estimated allocation</span>
                <span className="font-semibold text-primary-text">
                  {formatNgn(projectedRuleKobo)}
                </span>
              </div>
              <p className="text-caption text-text-secondary">
                Estimated, final amounts calculated by the server.
              </p>
            </div>

            {!kycApproved ? (
              <AlertBanner
                tone="warning"
                title="KYC verification required to activate"
                description="Complete KYC approval before activating split rules. You can save this rule as Paused now and activate it once verified."
              />
            ) : null}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" className="flex-1" onClick={() => setStep("form")}>
                Back to Edit
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                loading={mutation.isPending}
                loadingText="Saving…"
                onClick={() => mutation.mutate("paused")}
              >
                Save Paused
              </Button>
              <Button
                className="flex-1"
                disabled={!kycApproved}
                title={!kycApproved ? "Complete KYC verification to activate rules" : undefined}
                loading={mutation.isPending}
                loadingText="Activating…"
                onClick={() => mutation.mutate("active")}
              >
                {!kycApproved ? <Lock className="h-4 w-4" aria-hidden="true" /> : null}
                Confirm &amp; Activate
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
