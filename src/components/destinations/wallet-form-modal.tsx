"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertBanner } from "@/components/ui/alert-banner";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useAccentColors, useCategories } from "@/lib/api/hooks";
import {
  formatGroupedNairaInput,
  koboToNairaString,
  parsePositiveTargetKobo,
} from "@/lib/money/kobo";
import { WalletSchema } from "@/lib/api/schemas/common";
import { z } from "zod";

type WalletData = z.infer<typeof WalletSchema>;

interface WalletFormErrors {
  name?: string;
  categoryId?: string;
  accentColor?: string;
  targetAmount?: string;
}

export function WalletFormModal({
  open,
  onOpenChange,
  wallet,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallet?: WalletData | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(wallet?.id);

  const categoriesQuery = useCategories();
  const colorsQuery = useAccentColors(open);

  const [name, setName] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [accentColor, setAccentColor] = React.useState("");
  const [targetAmount, setTargetAmount] = React.useState("");
  const [noTarget, setNoTarget] = React.useState(false);
  const [createRuleNext, setCreateRuleNext] = React.useState(true);
  const [errors, setErrors] = React.useState<WalletFormErrors>({});
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setServerError(null);
    setErrors({});
    if (wallet) {
      setName(wallet.name);
      setCategoryId(
        wallet.categoryId ??
          (typeof wallet.category === "object" && wallet.category ? wallet.category.id : "") ??
          "",
      );
      setAccentColor(wallet.accentColor ?? "");
      if (typeof wallet.targetAmount === "number" && wallet.targetAmount > 0) {
        setTargetAmount(formatGroupedNairaInput(koboToNairaString(wallet.targetAmount)));
        setNoTarget(false);
      } else {
        setTargetAmount("");
        setNoTarget(true);
      }
      setCreateRuleNext(false);
    } else {
      setName("");
      setCategoryId("");
      setAccentColor("");
      setTargetAmount("");
      setNoTarget(false);
      setCreateRuleNext(true);
    }
  }, [open, wallet]);

  const mutation = useMutation({
    mutationFn: async (goToRule: boolean) => {
      let parsedTarget: number | null = null;
      if (!noTarget && targetAmount.trim()) {
        const parsed = parsePositiveTargetKobo(targetAmount);
        if ("error" in parsed) {
          throw new Error(parsed.error);
        }
        parsedTarget = parsed.kobo;
      }

      const body = {
        name: name.trim(),
        categoryId,
        accentColor,
        targetAmount: parsedTarget,
      };

      if (isEdit && wallet) {
        return {
          response: await apiRequest<Record<string, unknown>>(`/wallets/${wallet.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          }),
          goToRule,
        };
      }

      return {
        response: await apiRequest<Record<string, unknown>>("/wallets", {
          method: "POST",
          body: JSON.stringify(body),
        }),
        goToRule,
      };
    },
    onSuccess: ({ response, goToRule }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
      if (wallet?.id) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.walletDetail(wallet.id) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      onOpenChange(false);

      if (goToRule) {
        const createdObj = (
          typeof response?.wallet === "object" && response.wallet ? response.wallet : response
        ) as Record<string, unknown>;
        const newId = String(createdObj?.id ?? wallet?.id ?? "");
        if (newId) {
          router.push(`/split-rules?action=create&destinationType=wallet&destinationId=${newId}`);
        } else {
          router.push("/split-rules?action=create&destinationType=wallet");
        }
      }
    },
    onError: (err) => {
      if (err instanceof Error && err.message.includes("Target amount")) {
        setErrors((prev) => ({ ...prev, targetAmount: err.message }));
        return;
      }
      setServerError(normalizeError(err));
    },
  });

  const handleSubmit = () => {
    setServerError(null);
    const nextErrors: WalletFormErrors = {};

    if (!name.trim()) {
      nextErrors.name = "Wallet name is required";
    }
    if (!categoryId) {
      nextErrors.categoryId = "Select a category";
    }
    if (!accentColor) {
      nextErrors.accentColor = "Select an accent color";
    }
    if (!noTarget && targetAmount.trim()) {
      const parsed = parsePositiveTargetKobo(targetAmount);
      if ("error" in parsed) {
        nextErrors.targetAmount = parsed.error;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    mutation.mutate(!isEdit && createRuleNext);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEdit ? "Edit Wallet" : "Create New Wallet"}
        description="Organize your salary into goal-based internal Wallets. Targets are informational and never lock funds."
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
            handleSubmit();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="wallet-name" label="Wallet Name" required error={errors.name}>
              {({ id, hasError, ...aria }) => (
                <Input
                  id={id}
                  maxLength={60}
                  placeholder="e.g., Children school fees"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  hasError={hasError}
                  {...aria}
                />
              )}
            </Field>

            <Field id="wallet-category" label="Category" required error={errors.categoryId}>
              {({ id, hasError }) => (
                <Select
                  value={categoryId}
                  onValueChange={(value) => {
                    setCategoryId(value);
                    if (errors.categoryId) setErrors((prev) => ({ ...prev, categoryId: undefined }));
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

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="wallet-target"
              label="Target Amount (₦, optional)"
              error={errors.targetAmount}
            >
              {({ id, hasError, ...aria }) => (
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-body text-text-secondary"
                  >
                    ₦
                  </span>
                  <Input
                    id={id}
                    disabled={noTarget}
                    inputMode="decimal"
                    placeholder="1,000,000"
                    value={targetAmount}
                    onChange={(e) => {
                      setTargetAmount(formatGroupedNairaInput(e.target.value));
                      if (errors.targetAmount) {
                        setErrors((prev) => ({ ...prev, targetAmount: undefined }));
                      }
                    }}
                    hasError={hasError}
                    className="pl-7 tabular-nums"
                    {...aria}
                  />
                </div>
              )}
            </Field>

            <Field id="wallet-color" label="Accent Color" required error={errors.accentColor}>
              {({ id, hasError }) => (
                <Select
                  value={accentColor}
                  onValueChange={(value) => {
                    setAccentColor(value);
                    if (errors.accentColor) {
                      setErrors((prev) => ({ ...prev, accentColor: undefined }));
                    }
                  }}
                >
                  <SelectTrigger id={id} hasError={hasError}>
                    <SelectValue placeholder="Select color" />
                  </SelectTrigger>
                  <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                    {(colorsQuery.data ?? []).map((color) => (
                      <SelectItem key={color.key} value={color.key}>
                        <span className="inline-flex items-center gap-2">
                          {color.hex ? (
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-border"
                              style={{ backgroundColor: color.hex }}
                              aria-hidden="true"
                            />
                          ) : null}
                          <span>{color.label}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-caption text-text-secondary">
              <Checkbox
                checked={noTarget}
                onCheckedChange={(checked) => {
                  const next = Boolean(checked);
                  setNoTarget(next);
                  if (next) {
                    setTargetAmount("");
                    setErrors((prev) => ({ ...prev, targetAmount: undefined }));
                  }
                }}
              />
              <span>No targeted amount</span>
            </label>

            {!isEdit ? (
              <label className="flex cursor-pointer items-center gap-2 text-caption font-medium text-text-primary">
                <Checkbox
                  checked={createRuleNext}
                  onCheckedChange={(checked) => setCreateRuleNext(Boolean(checked))}
                />
                <span>Create a split rule for this next</span>
              </label>
            ) : null}
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              className="w-full whitespace-nowrap"
              loading={mutation.isPending}
              loadingText="Saving…"
              disabled={mutation.isPending}
            >
              Save Wallet
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
