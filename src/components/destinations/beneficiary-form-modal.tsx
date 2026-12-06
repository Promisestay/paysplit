"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertBanner } from "@/components/ui/alert-banner";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useBanks, useCategories } from "@/lib/api/hooks";
import { BeneficiarySchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type BeneficiaryData = z.infer<typeof BeneficiarySchema>;

export function BeneficiaryFormModal({
  open,
  onOpenChange,
  beneficiary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  beneficiary?: BeneficiaryData | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(beneficiary?.id);

  const banksQuery = useBanks(open && !isEdit);
  const categoriesQuery = useCategories();

  const [bankCode, setBankCode] = React.useState("");
  const [accountNumber, setAccountNumber] = React.useState("");
  const [resolvedAccountName, setResolvedAccountName] = React.useState<string | null>(null);
  const [resolveError, setResolveError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [resolving, setResolving] = React.useState(false);
  const [categoryId, setCategoryId] = React.useState("");
  const [narration, setNarration] = React.useState("");
  const [status, setStatus] = React.useState<"active" | "paused">("active");
  const [createRuleNext, setCreateRuleNext] = React.useState(true);
  const [categoryError, setCategoryError] = React.useState<string | undefined>();
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setServerError(null);
    setResolveError(null);
    setCategoryError(undefined);
    if (beneficiary) {
      setBankCode(beneficiary.bankCode ?? "");
      setAccountNumber(beneficiary.accountNumber ?? "");
      setResolvedAccountName(beneficiary.accountName ?? beneficiary.name ?? null);
      setCategoryId(
        beneficiary.categoryId ??
          (typeof beneficiary.category === "object" && beneficiary.category
            ? beneficiary.category.id
            : "") ??
          "",
      );
      setNarration(beneficiary.narration ?? "");
      setStatus(beneficiary.status === "paused" ? "paused" : "active");
      setCreateRuleNext(false);
    } else {
      setBankCode("");
      setAccountNumber("");
      setResolvedAccountName(null);
      setCategoryId("");
      setNarration("");
      setStatus("active");
      setCreateRuleNext(true);
    }
  }, [open, beneficiary]);

  React.useEffect(() => {
    if (isEdit || !bankCode || accountNumber.length !== 10) {
      if (!isEdit) {
        setResolvedAccountName(null);
        setResolveError(null);
      }
      return;
    }

    let cancelled = false;
    setResolving(true);
    setResolveError(null);

    apiRequest<{ accountName?: string }>("/beneficiaries/resolve", {
      method: "POST",
      body: JSON.stringify({ bankCode, accountNumber }),
    })
      .then((res) => {
        if (!cancelled) {
          setResolvedAccountName(res.accountName ?? null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setResolvedAccountName(null);
          setResolveError(normalizeError(err));
        }
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bankCode, accountNumber, isEdit]);

  const mutation = useMutation({
    mutationFn: async (redirectRule: boolean) => {
      if (isEdit && beneficiary) {
        return {
          response: await apiRequest<Record<string, unknown>>(`/beneficiaries/${beneficiary.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              categoryId,
              narration: narration.trim() || null,
              status,
            }),
          }),
          redirectRule,
        };
      }

      return {
        response: await apiRequest<Record<string, unknown>>("/beneficiaries", {
          method: "POST",
          body: JSON.stringify({
            bankCode,
            accountNumber,
            categoryId,
            narration: narration.trim() || undefined,
          }),
        }),
        redirectRule,
      };
    },
    onSuccess: ({ response, redirectRule }) => {
      void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
      if (beneficiary?.id) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.beneficiaryDetail(beneficiary.id) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      onOpenChange(false);

      if (redirectRule) {
        const createdObj = (
          typeof response?.beneficiary === "object" && response.beneficiary
            ? response.beneficiary
            : response
        ) as Record<string, unknown>;
        const newId = String(createdObj?.id ?? beneficiary?.id ?? "");
        if (newId) {
          router.push(`/split-rules?action=create&destinationType=beneficiary&destinationId=${newId}`);
        } else {
          router.push("/split-rules?action=create&destinationType=beneficiary");
        }
      }
    },
    onError: (err) => setServerError(normalizeError(err)),
  });

  const handleSave = () => {
    setServerError(null);
    setCategoryError(undefined);
    if (!isEdit) {
      if (!bankCode) {
        setServerError({
          kind: "client",
          title: "Bank required",
          message: "Select the beneficiary's bank.",
        });
        return;
      }
      if (accountNumber.length !== 10) {
        setServerError({
          kind: "client",
          title: "Invalid account number",
          message: "Enter a 10-digit NUBAN account number.",
        });
        return;
      }
      if (!resolvedAccountName) {
        setServerError({
          kind: "client",
          title: "Account confirmation required",
          message: "Confirm the resolved account name before saving this beneficiary.",
        });
        return;
      }
    }
    if (!categoryId) {
      setCategoryError("Select a category");
      return;
    }
    mutation.mutate(!isEdit && createRuleNext);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEdit ? "Edit Beneficiary" : "Add Beneficiary"}
        description="Save external bank recipient details for future split rules. Saving a beneficiary never initiates a transfer."
      >
        {serverError ? (
          <AlertBanner
            tone="error"
            title={serverError.title}
            description={serverError.message}
            className="mb-4"
          />
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
          className="space-y-4"
        >
          {!isEdit ? (
            <>
              <Field id="ben-bank" label="Bank Name" required>
                {({ id }) => (
                  <Select value={bankCode} onValueChange={setBankCode}>
                    <SelectTrigger id={id}>
                      <SelectValue
                        placeholder={banksQuery.isPending ? "Loading banks..." : "Select bank"}
                      />
                    </SelectTrigger>
                    <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                      {(banksQuery.data ?? []).map((bank) => (
                        <SelectItem key={bank.code} value={bank.code}>
                          {bank.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="ben-account"
                  label="Account Number (10 digits)"
                  required
                  hint="Account name is resolved automatically from the bank."
                >
                  {({ id, ...aria }) => (
                    <Input
                      id={id}
                      maxLength={10}
                      inputMode="numeric"
                      placeholder="0123456789"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                      {...aria}
                    />
                  )}
                </Field>

                <Field id="ben-category" label="Category" required error={categoryError}>
                  {({ id, hasError }) => (
                    <Select
                      value={categoryId}
                      onValueChange={(value) => {
                        setCategoryId(value);
                        if (categoryError) setCategoryError(undefined);
                      }}
                    >
                      <SelectTrigger id={id} hasError={hasError}>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                        {(categoriesQuery.data ?? []).map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>

              {resolving ? (
                <div className="flex items-center gap-2 rounded-control border border-border bg-background px-3 py-2 text-caption text-text-secondary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Resolving account name...
                </div>
              ) : null}

              {resolvedAccountName ? (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-control border border-emerald-200 bg-status-successBg/70 px-3 py-2 text-label text-status-success"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Confirmed account name: {resolvedAccountName}</span>
                </div>
              ) : null}

              {resolveError ? (
                <AlertBanner
                  tone="error"
                  title={resolveError.title}
                  description={resolveError.message}
                />
              ) : null}
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="ben-edit-cat" label="Category" required error={categoryError}>
                {({ id, hasError }) => (
                  <Select
                    value={categoryId}
                    onValueChange={(value) => {
                      setCategoryId(value);
                      if (categoryError) setCategoryError(undefined);
                    }}
                  >
                    <SelectTrigger id={id} hasError={hasError}>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                      {(categoriesQuery.data ?? []).map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Field id="ben-edit-status" label="Status" required>
                {({ id }) => (
                  <Select value={status} onValueChange={(v) => setStatus(v as "active" | "paused")}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="paused">Paused</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </Field>
            </div>
          )}

          <Field id="ben-narration" label="Payment Narration / Reference (optional)">
            {({ id, ...aria }) => (
              <Input
                id={id}
                maxLength={100}
                placeholder="e.g., Monthly rent or family allowance"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                {...aria}
              />
            )}
          </Field>

          {!isEdit ? (
            <label className="flex cursor-pointer items-center gap-2 pt-1 text-caption font-medium text-text-primary">
              <Checkbox
                checked={createRuleNext}
                onCheckedChange={(checked) => setCreateRuleNext(Boolean(checked))}
              />
              <span>Create a split rule for this next</span>
            </label>
          ) : null}

          <div className="pt-2">
            <Button
              type="submit"
              className="w-full whitespace-nowrap"
              loading={mutation.isPending}
              loadingText="Saving…"
              disabled={mutation.isPending}
            >
              Save Beneficiary
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
