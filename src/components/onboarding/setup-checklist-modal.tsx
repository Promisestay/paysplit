"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Check,
  CheckCircle2,
  FileText,
  Lock,
  Share2,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertBanner } from "@/components/ui/alert-banner";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import {
  queryKeys,
  useAccentColors,
  useBanks,
  useBeneficiaries,
  useCategories,
  useIncome,
  useSetupProgress,
  useWallets,
} from "@/lib/api/hooks";
import { useSalaryBaseline } from "@/lib/hooks/use-salary-baseline";
import { formatOrdinalDay } from "@/lib/money/dates";
import {
  formatGroupedNairaInput,
  formatNgn,
  koboToNairaString,
  parsePositiveTargetKobo,
  percentageOfSalaryKobo,
  toKobo,
} from "@/lib/money/kobo";
import { cn } from "@/lib/utils/cn";
import { isKycApproved } from "@/lib/utils/mask";

export type ChecklistStep = "income" | "wallet" | "beneficiary" | "rule";

interface CreatedWalletItem {
  id: string;
  name: string;
  balance: number;
}

interface CreatedBeneficiaryItem {
  id: string;
  name: string;
  bankName?: string;
}

const STEP_ITEMS: Array<{
  key: ChecklistStep;
  title: string;
  subtitle: string;
  icon: typeof Briefcase;
}> = [
  { key: "income", title: "Income", subtitle: "Salary Info", icon: Briefcase },
  { key: "wallet", title: "Wallets", subtitle: "Savings Pocket", icon: WalletIcon },
  { key: "beneficiary", title: "Recipients", subtitle: "Beneficiary", icon: FileText },
  { key: "rule", title: "Rules", subtitle: "Split Strategy", icon: Share2 },
];

export function SetupChecklistModal({
  open,
  onOpenChange,
  kycStatus,
  initialStep = "income",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kycStatus: string;
  initialStep?: ChecklistStep | "overview";
}) {
  const queryClient = useQueryClient();
  const kycOk = isKycApproved(kycStatus);

  const progressQuery = useSetupProgress();
  const incomeQuery = useIncome();
  const baseline = useSalaryBaseline();
  const categoriesQuery = useCategories();
  const accentColorsQuery = useAccentColors(open);
  const banksQuery = useBanks(open);
  const walletsQuery = useWallets();
  const beneficiariesQuery = useBeneficiaries({ limit: 50 });

  const resolvedInitial: ChecklistStep = initialStep === "overview" ? "income" : initialStep;
  const [step, setStep] = React.useState<ChecklistStep>(resolvedInitial);
  const [errorBanner, setErrorBanner] = React.useState<ReturnType<typeof normalizeError> | null>(
    null,
  );
  const stepHeadingRef = React.useRef<HTMLHeadingElement | null>(null);

  const [completedInSession, setCompletedInSession] = React.useState<
    Partial<Record<ChecklistStep, boolean>>
  >({});

  const [employerName, setEmployerName] = React.useState("");
  const [monthlySalary, setMonthlySalary] = React.useState("");
  const [paydayDay, setPaydayDay] = React.useState("");
  const [incomeErrors, setIncomeErrors] = React.useState<{
    employer?: string;
    salary?: string;
    payday?: string;
  }>({});

  const [walletName, setWalletName] = React.useState("");
  const [walletCategoryId, setWalletCategoryId] = React.useState("");
  const [walletColor, setWalletColor] = React.useState("");
  const [walletTarget, setWalletTarget] = React.useState("");
  const [noTarget, setNoTarget] = React.useState(false);
  const [walletErrors, setWalletErrors] = React.useState<{
    name?: string;
    category?: string;
    target?: string;
    color?: string;
  }>({});
  const [createdWallet, setCreatedWallet] = React.useState<CreatedWalletItem | null>(null);

  const [bankCode, setBankCode] = React.useState("");
  const [accountNumber, setAccountNumber] = React.useState("");
  const [resolvedName, setResolvedName] = React.useState<string | null>(null);
  const [resolvingAccount, setResolvingAccount] = React.useState(false);
  const [resolveFailedMsg, setResolveFailedMsg] = React.useState<string | null>(null);
  const [benCategoryId, setBenCategoryId] = React.useState("");
  const [narration, setNarration] = React.useState("");
  const [benErrors, setBenErrors] = React.useState<{
    bank?: string;
    account?: string;
    category?: string;
  }>({});
  const [createdBeneficiary, setCreatedBeneficiary] = React.useState<CreatedBeneficiaryItem | null>(
    null,
  );

  const [ruleName, setRuleName] = React.useState("");
  const [ruleDestType, setRuleDestType] = React.useState<"wallet" | "beneficiary">("wallet");
  const [ruleDestId, setRuleDestId] = React.useState("");
  const [ruleMethod, setRuleMethod] = React.useState<"fixed" | "percentage">("fixed");
  const [ruleValue, setRuleValue] = React.useState("");
  const [rulePriority, setRulePriority] = React.useState("10");
  const [ruleErrors, setRuleErrors] = React.useState<{
    name?: string;
    dest?: string;
    value?: string;
  }>({});

  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (open && !wasOpenRef.current) {
      setErrorBanner(null);
      setStep(initialStep === "overview" ? "income" : initialStep);
    }
    wasOpenRef.current = open;
  }, [open, initialStep]);

  React.useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      stepHeadingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, step]);

  React.useEffect(() => {
    if (incomeQuery.data) {
      const inc = incomeQuery.data;
      if (typeof inc.employerName === "string") setEmployerName(inc.employerName);
      if (typeof inc.monthlyAmount === "number" && inc.monthlyAmount > 0) {
        setMonthlySalary(formatGroupedNairaInput(koboToNairaString(inc.monthlyAmount)));
      }
      if (typeof inc.paydayDay === "number" && inc.paydayDay >= 1 && inc.paydayDay <= 31) {
        setPaydayDay(String(inc.paydayDay));
      }
    }
  }, [incomeQuery.data]);

  React.useEffect(() => {
    if (!bankCode || accountNumber.length !== 10) {
      setResolvedName(null);
      setResolveFailedMsg(null);
      return;
    }
    let cancelled = false;
    setResolvingAccount(true);
    setResolveFailedMsg(null);
    apiRequest<{ accountName?: string }>("/beneficiaries/resolve", {
      method: "POST",
      body: JSON.stringify({ bankCode, accountNumber }),
    })
      .then((res) => {
        if (!cancelled) {
          setResolvedName(res.accountName ?? null);
          if (!res.accountName) {
            setResolveFailedMsg("Could not confirm account holder name.");
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setResolvedName(null);
          setResolveFailedMsg(normalizeError(err).message);
        }
      })
      .finally(() => {
        if (!cancelled) setResolvingAccount(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bankCode, accountNumber]);

  const availableWallets = React.useMemo(() => {
    const list: CreatedWalletItem[] = (walletsQuery.data ?? []).map((w) => ({
      id: w.id,
      name: w.name,
      balance: w.balance ?? 0,
    }));
    if (createdWallet && !list.some((w) => w.id === createdWallet.id)) {
      list.unshift(createdWallet);
    }
    return list;
  }, [walletsQuery.data, createdWallet]);

  const availableBeneficiaries = React.useMemo(() => {
    const list: CreatedBeneficiaryItem[] = (beneficiariesQuery.data?.items ?? []).map((b) => ({
      id: b.id,
      name: b.accountName ?? b.name ?? b.bankName ?? b.id,
      bankName: b.bankName,
    }));
    if (createdBeneficiary && !list.some((b) => b.id === createdBeneficiary.id)) {
      list.unshift(createdBeneficiary);
    }
    return list;
  }, [beneficiariesQuery.data?.items, createdBeneficiary]);

  React.useEffect(() => {
    if (step !== "rule") return;
    if (ruleDestType === "wallet" && availableWallets.length === 0 && availableBeneficiaries.length > 0) {
      setRuleDestType("beneficiary");
      setRuleDestId(createdBeneficiary?.id ?? availableBeneficiaries[0]!.id);
      return;
    }
    if (ruleDestType === "wallet" && availableWallets.length > 0) {
      const stillValid = availableWallets.some((w) => w.id === ruleDestId);
      if (!stillValid) {
        setRuleDestId(createdWallet?.id ?? availableWallets[0]!.id);
      }
    } else if (ruleDestType === "beneficiary" && availableBeneficiaries.length > 0) {
      const stillValid = availableBeneficiaries.some((b) => b.id === ruleDestId);
      if (!stillValid) {
        setRuleDestId(createdBeneficiary?.id ?? availableBeneficiaries[0]!.id);
      }
    } else {
      if (ruleDestId) setRuleDestId("");
    }
  }, [
    step,
    ruleDestType,
    ruleDestId,
    availableWallets,
    availableBeneficiaries,
    createdWallet,
    createdBeneficiary,
  ]);

  const incomeMutation = useMutation({
    mutationFn: () =>
      apiRequest("/setup/income", {
        method: "PUT",
        body: JSON.stringify({
          employerName: employerName.trim(),
          monthlyAmount: toKobo(monthlySalary),
          paydayDay: Number(paydayDay),
        }),
      }),
    onSuccess: async () => {
      setCompletedInSession((prev) => ({ ...prev, income: true }));
      await queryClient.invalidateQueries({ queryKey: queryKeys.setupIncome });
      await queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      setStep("wallet");
    },
    onError: (err) => setErrorBanner(normalizeError(err)),
  });

  const walletMutation = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>("/wallets", {
        method: "POST",
        body: JSON.stringify({
          name: walletName.trim(),
          categoryId: walletCategoryId,
          accentColor: walletColor,
          targetAmount: noTarget || !walletTarget.trim() ? null : toKobo(walletTarget),
        }),
      }),
    onSuccess: async (res) => {
      const obj = (typeof res?.wallet === "object" && res.wallet ? res.wallet : res) as Record<
        string,
        unknown
      >;
      if (typeof obj?.id === "string") {
        setCreatedWallet({
          id: obj.id,
          name: String(obj.name ?? walletName.trim()),
          balance: typeof obj.balance === "number" ? obj.balance : 0,
        });
        setRuleDestType("wallet");
        setRuleDestId(obj.id);
      }
      setCompletedInSession((prev) => ({ ...prev, wallet: true }));
      await queryClient.invalidateQueries({ queryKey: queryKeys.wallets });
      await queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      setStep("beneficiary");
    },
    onError: (err) => setErrorBanner(normalizeError(err)),
  });

  const beneficiaryMutation = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>("/beneficiaries", {
        method: "POST",
        body: JSON.stringify({
          bankCode,
          accountNumber,
          categoryId: benCategoryId,
          narration: narration.trim() || undefined,
        }),
      }),
    onSuccess: async (res) => {
      const obj = (
        typeof res?.beneficiary === "object" && res.beneficiary ? res.beneficiary : res
      ) as Record<string, unknown>;
      if (typeof obj?.id === "string") {
        const selectedBank = (banksQuery.data ?? []).find((b) => b.code === bankCode);
        setCreatedBeneficiary({
          id: obj.id,
          name: String(obj.accountName ?? obj.name ?? resolvedName ?? obj.id),
          bankName: selectedBank?.name,
        });
        if (!createdWallet) {
          setRuleDestType("beneficiary");
          setRuleDestId(obj.id);
        }
      }
      setCompletedInSession((prev) => ({ ...prev, beneficiary: true }));
      await queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      setStep("rule");
    },
    onError: (err) => setErrorBanner(normalizeError(err)),
  });

  const ruleMutation = useMutation({
    mutationFn: (status: "active" | "paused") =>
      apiRequest("/split-rules", {
        method: "POST",
        body: JSON.stringify({
          name: ruleName.trim(),
          priority: Number(rulePriority),
          destinationType: ruleDestType,
          walletId: ruleDestType === "wallet" ? ruleDestId : undefined,
          beneficiaryId: ruleDestType === "beneficiary" ? ruleDestId : undefined,
          method: ruleMethod,
          value: ruleMethod === "fixed" ? toKobo(ruleValue) : Number(ruleValue),
          status,
        }),
      }),
    onSuccess: async () => {
      setCompletedInSession((prev) => ({ ...prev, rule: true }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["split-rules"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.splitRulesSummary }),
        queryClient.invalidateQueries({ queryKey: queryKeys.wallets }),
        queryClient.invalidateQueries({ queryKey: ["beneficiaries"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary }),
      ]);
      onOpenChange(false);
    },
    onError: (err) => setErrorBanner(normalizeError(err)),
  });

  const onboardingObj = (
    progressQuery.data && typeof progressQuery.data === "object" && progressQuery.data.onboarding
      ? progressQuery.data.onboarding
      : {}
  ) as Record<string, unknown>;
  const checklistObj = (
    typeof onboardingObj.setupChecklist === "object" && onboardingObj.setupChecklist !== null
      ? onboardingObj.setupChecklist
      : {}
  ) as Record<string, unknown>;

  const doneMap: Record<ChecklistStep, boolean> = {
    income: Boolean(checklistObj.salaryDateSet) || Boolean(completedInSession.income),
    wallet: Boolean(checklistObj.hasWallet) || Boolean(completedInSession.wallet),
    beneficiary: Boolean(checklistObj.hasBeneficiary) || Boolean(completedInSession.beneficiary),
    rule: Boolean(checklistObj.hasSplitRule) || Boolean(completedInSession.rule),
  };

  const currentIdx = STEP_ITEMS.findIndex((s) => s.key === step);

  const handleIncomeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const nextErrors: { employer?: string; salary?: string; payday?: string } = {};
    if (!employerName.trim()) {
      nextErrors.employer = "Employer name is required";
    }
    const parsedSalary = parsePositiveTargetKobo(monthlySalary);
    if ("error" in parsedSalary) {
      nextErrors.salary = "Enter a positive monthly salary amount";
    }
    const dayNum = Number(paydayDay);
    if (!paydayDay || !Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
      nextErrors.payday = "Select your expected payday day (1 to 31)";
    }
    if (Object.keys(nextErrors).length > 0) {
      setIncomeErrors(nextErrors);
      return;
    }
    setIncomeErrors({});
    incomeMutation.mutate();
  };

  const handleWalletSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const nextErrors: { name?: string; category?: string; target?: string; color?: string } = {};
    if (!walletName.trim()) {
      nextErrors.name = "Wallet name is required";
    }
    if (!walletCategoryId) {
      nextErrors.category = "Select a category";
    }
    if (!walletColor) {
      nextErrors.color = "Select an accent color";
    }
    if (!noTarget && walletTarget.trim()) {
      const parsed = parsePositiveTargetKobo(walletTarget);
      if ("error" in parsed) {
        nextErrors.target = parsed.error;
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setWalletErrors(nextErrors);
      return;
    }
    setWalletErrors({});
    walletMutation.mutate();
  };

  const handleBeneficiarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const nextErrors: { bank?: string; account?: string; category?: string } = {};
    if (!bankCode) {
      nextErrors.bank = "Select a bank";
    }
    if (accountNumber.length !== 10) {
      nextErrors.account = "Enter a 10-digit NUBAN account number";
    } else if (!resolvedName) {
      nextErrors.account = resolveFailedMsg ?? "Confirm resolved account name before continuing";
    }
    if (!benCategoryId) {
      nextErrors.category = "Select a category";
    }
    if (Object.keys(nextErrors).length > 0) {
      setBenErrors(nextErrors);
      return;
    }
    setBenErrors({});
    beneficiaryMutation.mutate();
  };

  const handleRuleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const nextErrors: { name?: string; dest?: string; value?: string } = {};
    if (!ruleName.trim()) {
      nextErrors.name = "Rule name is required";
    }
    if (!ruleDestId) {
      nextErrors.dest = "Select a destination";
    }
    if (ruleMethod === "fixed") {
      const parsed = parsePositiveTargetKobo(ruleValue);
      if ("error" in parsed) {
        nextErrors.value = "Enter a positive fixed amount";
      }
    } else {
      const pct = Number(ruleValue);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
        nextErrors.value = "Enter a percentage greater than 0 and up to 100";
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setRuleErrors(nextErrors);
      return;
    }
    setRuleErrors({});
    ruleMutation.mutate(kycOk ? "active" : "paused");
  };

  const parsedRulePreviewKobo = React.useMemo(() => {
    if (!ruleValue.trim()) return null;
    if (ruleMethod === "fixed") {
      const parsed = parsePositiveTargetKobo(ruleValue);
      return "kobo" in parsed ? parsed.kobo : null;
    }
    const pct = Number(ruleValue);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return null;
    const activeBaseline =
      baseline.baselineKobo ??
      (() => {
        const parsed = parsePositiveTargetKobo(monthlySalary);
        return "kobo" in parsed ? parsed.kobo : null;
      })();
    if (activeBaseline === null) return null;
    return percentageOfSalaryKobo(activeBaseline, pct);
  }, [ruleValue, ruleMethod, baseline.baselineKobo, monthlySalary]);

  const noDestinationsExist =
    availableWallets.length === 0 && availableBeneficiaries.length === 0;
  const currentDestListEmpty =
    ruleDestType === "wallet"
      ? availableWallets.length === 0
      : availableBeneficiaries.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Configure your Salary Partitions"
        description="Complete 4 steps to activate automated salary distribution"
        hideHeader
        hideClose
        className="max-w-[660px] overflow-x-hidden rounded-[20px] p-0 shadow-modal"
      >
        <div className="modal-header-wave relative overflow-hidden px-8 pb-4 pt-7 text-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 660 88"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 top-0 h-[84px] w-full opacity-60"
          >
            <path
              d="M0 0 H660 V30 C520 68 380 10 230 40 C120 62 45 50 0 28 Z"
              fill="#D9DEE5"
              fillOpacity="0.45"
            />
            <path
              d="M0 10 C150 -6 290 48 470 22 C560 10 618 20 660 32 V0 H0 Z"
              fill="#E4E7EC"
              fillOpacity="0.5"
            />
          </svg>

          <DialogClose
            aria-label="Close setup checklist"
            className="absolute right-4 top-4 z-10 inline-flex h-8 w-8 min-h-[24px] min-w-[24px] items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-surface/80 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DialogClose>

          <DialogTitle className="relative z-10 text-[22px] font-semibold tracking-tight text-text-primary">
            Configure your Salary Partitions
          </DialogTitle>
          <DialogDescription className="relative z-10 mt-1 text-caption text-text-secondary">
            Complete 4 steps to activate automated salary distribution
          </DialogDescription>

          <nav aria-label="Setup steps" className="relative z-10 mx-auto mt-5 max-w-[440px]">
            <ol className="grid grid-cols-4 gap-2">
              {STEP_ITEMS.map((item, idx) => {
                const Icon = item.icon;
                const isCurrent = item.key === step;
                const isDone = doneMap[item.key];
                const isActiveOrDone = isCurrent || isDone;
                const prevDone = idx > 0 && (doneMap[STEP_ITEMS[idx - 1]!.key] || currentIdx >= idx);

                return (
                  <li
                    key={item.key}
                    aria-current={isCurrent ? "step" : undefined}
                    className="relative flex flex-col items-center text-center"
                  >
                    {idx > 0 ? (
                      <div
                        aria-hidden="true"
                        className="absolute right-1/2 top-[22px] -z-10 flex h-[2px] w-full -translate-x-0 items-center"
                      >
                        <div
                          className={cn(
                            "h-[2px] w-full",
                            prevDone ? "bg-primary" : "bg-border",
                          )}
                        />
                      </div>
                    ) : null}

                    {idx < STEP_ITEMS.length - 1 && isCurrent ? (
                      <div
                        aria-hidden="true"
                        className="absolute left-1/2 top-[22px] -z-10 flex h-[2px] w-1/2 items-center"
                      >
                        <div className="h-[2px] flex-1 bg-primary" />
                        <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                      </div>
                    ) : null}

                    <div
                      className={cn(
                        "relative flex h-11 w-11 items-center justify-center rounded-[10px] border transition-colors",
                        isCurrent
                          ? "border-primary/40 bg-[#CBEAFF] text-primary-text ring-2 ring-primary/30"
                          : isDone
                            ? "border-sky-200 bg-[#CBEAFF] text-primary-text"
                            : "border-border bg-background text-text-secondary",
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      {isDone ? (
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-status-success text-white shadow-sm">
                          <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                        </span>
                      ) : null}
                    </div>

                    <span
                      className={cn(
                        "mt-2 text-label leading-tight",
                        isActiveOrDone ? "font-semibold text-text-primary" : "font-medium text-text-secondary",
                      )}
                    >
                      {item.title}
                      {isDone ? <span className="sr-only"> (Completed)</span> : null}
                    </span>
                    <span className="text-caption leading-tight text-text-secondary">
                      {item.subtitle}
                    </span>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>

        <div className="px-8 pb-6 pt-2">
          {errorBanner ? (
            <AlertBanner
              tone="error"
              title={errorBanner.title}
              description={errorBanner.message}
              className="mb-4"
            />
          ) : null}

          {step === "income" ? (
            <form onSubmit={handleIncomeSubmit} noValidate className="space-y-4">
              <h3
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-card-title font-semibold text-text-primary focus:outline-none"
              >
                Salary Income Source
              </h3>

              <Field id="setup-employer" label="Employer" required error={incomeErrors.employer}>
                {({ id, hasError, ...aria }) => (
                  <Input
                    id={id}
                    placeholder="e.g., Acme Ltd"
                    value={employerName}
                    hasError={hasError}
                    onChange={(e) => {
                      setEmployerName(e.target.value);
                      if (incomeErrors.employer) {
                        setIncomeErrors((prev) => ({ ...prev, employer: undefined }));
                      }
                    }}
                    {...aria}
                  />
                )}
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  id="setup-salary"
                  label="Monthly Salary Amount"
                  required
                  error={incomeErrors.salary}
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
                        inputMode="decimal"
                        placeholder="e.g., 250,000"
                        value={monthlySalary}
                        hasError={hasError}
                        className="pl-7 tabular-nums"
                        onChange={(e) => {
                          setMonthlySalary(formatGroupedNairaInput(e.target.value));
                          if (incomeErrors.salary) {
                            setIncomeErrors((prev) => ({ ...prev, salary: undefined }));
                          }
                        }}
                        {...aria}
                      />
                    </div>
                  )}
                </Field>

                <Field
                  id="setup-payday"
                  label="Expected Payday Day of Month"
                  required
                  hint="Days 29-31 use the last day of shorter months."
                  error={incomeErrors.payday}
                >
                  {({ id, hasError, ...aria }) => (
                    <Select
                      value={paydayDay}
                      onValueChange={(value) => {
                        setPaydayDay(value);
                        if (incomeErrors.payday) {
                          setIncomeErrors((prev) => ({ ...prev, payday: undefined }));
                        }
                      }}
                    >
                      <SelectTrigger id={id} hasError={hasError} aria-describedby={aria["aria-describedby"]}>
                        <SelectValue placeholder="Select payday" />
                      </SelectTrigger>
                      <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                          <SelectItem key={d} value={String(d)}>
                            {formatOrdinalDay(d)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>

              <div className="mt-2 flex items-center gap-3 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    setErrorBanner(null);
                    setStep("wallet");
                  }}
                >
                  Skip
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  className="flex-1"
                  loading={incomeMutation.isPending}
                  loadingText="Saving…"
                >
                  Next
                </Button>
              </div>
            </form>
          ) : null}

          {step === "wallet" ? (
            <form onSubmit={handleWalletSubmit} noValidate className="space-y-4">
              <h3
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-card-title font-semibold text-text-primary focus:outline-none"
              >
                Create First Wallet
              </h3>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="setup-w-name" label="Wallet Name" required error={walletErrors.name}>
                  {({ id, hasError, ...aria }) => (
                    <Input
                      id={id}
                      placeholder="e.g., Children school fees"
                      value={walletName}
                      hasError={hasError}
                      onChange={(e) => {
                        setWalletName(e.target.value);
                        if (walletErrors.name) {
                          setWalletErrors((prev) => ({ ...prev, name: undefined }));
                        }
                      }}
                      {...aria}
                    />
                  )}
                </Field>

                <Field id="setup-w-cat" label="Select Category" required error={walletErrors.category}>
                  {({ id, hasError, ...aria }) => (
                    <Select
                      value={walletCategoryId}
                      onValueChange={(value) => {
                        setWalletCategoryId(value);
                        if (walletErrors.category) {
                          setWalletErrors((prev) => ({ ...prev, category: undefined }));
                        }
                      }}
                    >
                      <SelectTrigger id={id} hasError={hasError} aria-describedby={aria["aria-describedby"]}>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                        {(categoriesQuery.data ?? []).map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  id="setup-w-target"
                  label="Budget Target Amount (₦)"
                  error={walletErrors.target}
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
                        placeholder="e.g., 1,500,000"
                        value={walletTarget}
                        hasError={hasError}
                        className="pl-7 tabular-nums"
                        onChange={(e) => {
                          setWalletTarget(formatGroupedNairaInput(e.target.value));
                          if (walletErrors.target) {
                            setWalletErrors((prev) => ({ ...prev, target: undefined }));
                          }
                        }}
                        {...aria}
                      />
                    </div>
                  )}
                </Field>

                <Field id="setup-w-color" label="Accent Color" required error={walletErrors.color}>
                  {({ id, hasError, ...aria }) => (
                    <Select
                      value={walletColor}
                      onValueChange={(value) => {
                        setWalletColor(value);
                        if (walletErrors.color) {
                          setWalletErrors((prev) => ({ ...prev, color: undefined }));
                        }
                      }}
                    >
                      <SelectTrigger id={id} hasError={hasError} aria-describedby={aria["aria-describedby"]}>
                        <SelectValue placeholder="Select color" />
                      </SelectTrigger>
                      <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                        {(accentColorsQuery.data ?? []).map((c) => (
                          <SelectItem key={c.key} value={c.key}>
                            <span className="inline-flex items-center gap-2">
                              {c.hex ? (
                                <span
                                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-border"
                                  style={{ backgroundColor: c.hex }}
                                  aria-hidden="true"
                                />
                              ) : null}
                              <span>{c.label}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>

              <label className="flex min-h-[24px] cursor-pointer items-center gap-2 text-caption text-text-secondary">
                <Checkbox
                  checked={noTarget}
                  onCheckedChange={(checked) => {
                    const next = Boolean(checked);
                    setNoTarget(next);
                    if (next) {
                      setWalletTarget("");
                      setWalletErrors((prev) => ({ ...prev, target: undefined }));
                    }
                  }}
                />
                <span>No targeted amount</span>
              </label>

              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="flex-1"
                    onClick={() => {
                      setErrorBanner(null);
                      setStep("income");
                    }}
                  >
                    Go Back
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    className="flex-1"
                    loading={walletMutation.isPending}
                    loadingText="Creating…"
                  >
                    Next
                  </Button>
                </div>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setStep("beneficiary");
                    }}
                    className="inline-flex min-h-[24px] items-center px-2 py-1 text-caption font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text"
                  >
                    Skip for now
                  </button>
                </div>
              </div>
            </form>
          ) : null}

          {step === "beneficiary" ? (
            <form onSubmit={handleBeneficiarySubmit} noValidate className="space-y-4">
              <h3
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-card-title font-semibold text-text-primary focus:outline-none"
              >
                Create First Recipient/Beneficiary
              </h3>

              <div className="space-y-3 rounded-card border border-border/80 bg-surface p-4">
                <Field id="setup-b-bank" label="Bank Name" required error={benErrors.bank}>
                  {({ id, hasError, ...aria }) => (
                    <Select
                      value={bankCode}
                      onValueChange={(value) => {
                        setBankCode(value);
                        if (benErrors.bank) {
                          setBenErrors((prev) => ({ ...prev, bank: undefined }));
                        }
                      }}
                    >
                      <SelectTrigger id={id} hasError={hasError} aria-describedby={aria["aria-describedby"]}>
                        <SelectValue
                          placeholder={banksQuery.isPending ? "Loading banks..." : "e.g., Access Bank"}
                        />
                      </SelectTrigger>
                      <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                        {(banksQuery.data ?? []).map((b) => (
                          <SelectItem key={b.code} value={b.code}>
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id="setup-b-acct"
                    label="Account Number (10 Digits)"
                    required
                    error={benErrors.account}
                  >
                    {({ id, hasError, ...aria }) => (
                      <Input
                        id={id}
                        maxLength={10}
                        inputMode="numeric"
                        placeholder="e.g., 0123456789"
                        value={accountNumber}
                        hasError={hasError}
                        onChange={(e) => {
                          setAccountNumber(e.target.value.replace(/\D/g, ""));
                          if (benErrors.account) {
                            setBenErrors((prev) => ({ ...prev, account: undefined }));
                          }
                        }}
                        {...aria}
                      />
                    )}
                  </Field>

                  <Field id="setup-b-cat" label="Select Category" required error={benErrors.category}>
                    {({ id, hasError, ...aria }) => (
                      <Select
                        value={benCategoryId}
                        onValueChange={(value) => {
                          setBenCategoryId(value);
                          if (benErrors.category) {
                            setBenErrors((prev) => ({ ...prev, category: undefined }));
                          }
                        }}
                      >
                        <SelectTrigger id={id} hasError={hasError} aria-describedby={aria["aria-describedby"]}>
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                          {(categoriesQuery.data ?? []).map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                </div>

                {resolvingAccount ? (
                  <p className="text-caption text-text-secondary">Resolving account name...</p>
                ) : resolvedName ? (
                  <p role="status" className="flex items-center gap-1.5 text-label text-status-success">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{resolvedName}</span>
                  </p>
                ) : resolveFailedMsg ? (
                  <p role="alert" className="text-label text-status-error">
                    {resolveFailedMsg}
                  </p>
                ) : null}

                <Field id="setup-b-narration" label="Payment Narration / Reference Note (optional)">
                  {({ id, ...aria }) => (
                    <Input
                      id={id}
                      placeholder="e.g., payment for rent"
                      value={narration}
                      onChange={(e) => setNarration(e.target.value)}
                      {...aria}
                    />
                  )}
                </Field>

                <p className="text-caption text-text-secondary">
                  Saving a beneficiary never initiates a transfer.
                </p>
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="flex-1"
                    onClick={() => {
                      setErrorBanner(null);
                      setStep("wallet");
                    }}
                  >
                    Go Back
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    className="flex-1 whitespace-nowrap"
                    loading={beneficiaryMutation.isPending}
                    loadingText="Saving…"
                  >
                    Create Split Rule
                  </Button>
                </div>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setStep("rule");
                    }}
                    className="inline-flex min-h-[24px] items-center px-2 py-1 text-caption font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text"
                  >
                    Skip for now
                  </button>
                </div>
              </div>
            </form>
          ) : null}

          {step === "rule" ? (
            <form onSubmit={handleRuleSubmit} noValidate className="space-y-4">
              <h3
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-card-title font-semibold text-text-primary focus:outline-none"
              >
                Create First Split Rule
              </h3>

              {noDestinationsExist ? (
                <div className="space-y-4 rounded-card border border-border bg-background p-5 text-center">
                  <p className="text-body font-medium text-text-primary">
                    Create a wallet or beneficiary first
                  </p>
                  <p className="text-caption text-text-secondary">
                    You need at least one saved Wallet or Beneficiary before creating a split rule.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setErrorBanner(null);
                        setStep("wallet");
                      }}
                    >
                      Go Back
                    </Button>
                    <button
                      type="button"
                      onClick={() => onOpenChange(false)}
                      className="inline-flex min-h-[24px] items-center px-2 py-1 text-caption font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline"
                    >
                      Skip for now
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {!kycOk ? (
                    <AlertBanner
                      tone="info"
                      title="Pre-KYC rule saving"
                      description="Because KYC verification is not approved yet, your rule is saved as Paused and activates automatically after identity verification is approved."
                    />
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="setup-r-name" label="Rule Name" required error={ruleErrors.name}>
                      {({ id, hasError, ...aria }) => (
                        <Input
                          id={id}
                          placeholder="e.g., Monthly Emergency Save"
                          value={ruleName}
                          hasError={hasError}
                          onChange={(e) => {
                            setRuleName(e.target.value);
                            if (ruleErrors.name) {
                              setRuleErrors((prev) => ({ ...prev, name: undefined }));
                            }
                          }}
                          {...aria}
                        />
                      )}
                    </Field>

                    <Field id="setup-r-prio" label="Priority" required>
                      {({ id }) => (
                        <Select value={rulePriority} onValueChange={setRulePriority}>
                          <SelectTrigger id={id}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                              <SelectItem key={n} value={String(n)}>
                                {n}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-label text-text-primary">
                      Destination Type <span className="text-status-error">*</span>
                    </p>
                    <div role="radiogroup" aria-label="Destination Type" className="grid gap-2.5 sm:grid-cols-2">
                      {(
                        [
                          {
                            id: "wallet" as const,
                            label: "Move to Wallet",
                            desc: "Internal budget, savings pocket",
                            icon: WalletIcon,
                          },
                          {
                            id: "beneficiary" as const,
                            label: "Send to Beneficiary",
                            desc: "External bank payout",
                            icon: FileText,
                          },
                        ] as const
                      ).map((opt) => {
                        const OptIcon = opt.icon;
                        const selected = ruleDestType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              setRuleDestType(opt.id);
                              setRuleDestId("");
                              setRuleErrors((prev) => ({ ...prev, dest: undefined }));
                            }}
                            className={cn(
                              "flex min-h-[48px] items-center justify-between gap-2.5 rounded-card border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text",
                              selected
                                ? "border-2 border-text-primary bg-surface"
                                : "border-border bg-surface hover:bg-background",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-background text-text-primary">
                                <OptIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-label font-semibold text-text-primary">
                                  {opt.label}
                                </p>
                                <p className="truncate text-caption text-text-secondary">{opt.desc}</p>
                              </div>
                            </div>
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                selected ? "border-text-primary" : "border-border",
                              )}
                            >
                              {selected ? <span className="h-2 w-2 rounded-full bg-text-primary" /> : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {currentDestListEmpty ? (
                    <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-background p-3 text-caption">
                      <span className="text-text-primary">
                        Create a {ruleDestType === "wallet" ? "wallet" : "beneficiary"} first to select it here.
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setStep(ruleDestType === "wallet" ? "wallet" : "beneficiary")}
                      >
                        Go Back
                      </Button>
                    </div>
                  ) : (
                    <Field
                      id="setup-r-dest"
                      label={ruleDestType === "wallet" ? "Select Wallet" : "Select Beneficiary"}
                      required
                      error={ruleErrors.dest}
                    >
                      {({ id, hasError, ...aria }) => (
                        <Select
                          value={ruleDestId}
                          onValueChange={(value) => {
                            setRuleDestId(value);
                            if (ruleErrors.dest) {
                              setRuleErrors((prev) => ({ ...prev, dest: undefined }));
                            }
                          }}
                        >
                          <SelectTrigger id={id} hasError={hasError} aria-describedby={aria["aria-describedby"]}>
                            <SelectValue
                              placeholder={
                                ruleDestType === "wallet" ? "Select wallet" : "Select beneficiary"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent side="bottom" avoidCollisions collisionPadding={12}>
                            {ruleDestType === "wallet"
                              ? availableWallets.map((w) => (
                                  <SelectItem key={w.id} value={w.id}>
                                    {w.name} (current bal: {formatNgn(w.balance, { forceDecimals: true })})
                                  </SelectItem>
                                ))
                              : availableBeneficiaries.map((b) => (
                                  <SelectItem key={b.id} value={b.id}>
                                    {b.name}
                                    {b.bankName ? ` (${b.bankName})` : ""}
                                  </SelectItem>
                                ))}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                  )}

                  <div className="space-y-2">
                    <Field
                      id="setup-r-value"
                      label="Allocation Method & Value"
                      required
                      error={ruleErrors.value}
                    >
                      {({ id, hasError, ...aria }) => (
                        <div className="space-y-2">
                          <div className="inline-flex rounded-control border border-border bg-background p-0.5 text-button-sm">
                            <button
                              type="button"
                              aria-pressed={ruleMethod === "fixed"}
                              onClick={() => {
                                setRuleMethod("fixed");
                                setRuleValue("");
                                setRuleErrors((prev) => ({ ...prev, value: undefined }));
                              }}
                              className={cn(
                                "min-h-[28px] rounded-control px-3 py-1 font-medium transition-colors",
                                ruleMethod === "fixed"
                                  ? "bg-surface text-text-primary shadow-sm"
                                  : "text-text-secondary hover:text-text-primary",
                              )}
                            >
                              Fixed amount (₦)
                            </button>
                            <button
                              type="button"
                              aria-pressed={ruleMethod === "percentage"}
                              onClick={() => {
                                setRuleMethod("percentage");
                                setRuleValue("");
                                setRuleErrors((prev) => ({ ...prev, value: undefined }));
                              }}
                              className={cn(
                                "min-h-[28px] rounded-control px-3 py-1 font-medium transition-colors",
                                ruleMethod === "percentage"
                                  ? "bg-surface text-text-primary shadow-sm"
                                  : "text-text-secondary hover:text-text-primary",
                              )}
                            >
                              Percentage (%)
                            </button>
                          </div>

                          <div className="relative">
                            {ruleMethod === "fixed" ? (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-body text-text-secondary"
                              >
                                ₦
                              </span>
                            ) : null}
                            <Input
                              id={id}
                              inputMode="decimal"
                              placeholder={ruleMethod === "fixed" ? "e.g., 30,000" : "e.g., 15"}
                              value={ruleValue}
                              hasError={hasError}
                              className={cn(ruleMethod === "fixed" ? "pl-7" : "", "tabular-nums")}
                              onChange={(e) => {
                                setRuleValue(
                                  ruleMethod === "fixed"
                                    ? formatGroupedNairaInput(e.target.value)
                                    : e.target.value,
                                );
                                if (ruleErrors.value) {
                                  setRuleErrors((prev) => ({ ...prev, value: undefined }));
                                }
                              }}
                              {...aria}
                            />
                          </div>
                        </div>
                      )}
                    </Field>
                  </div>

                  {kycOk ? (
                    <div className="rounded-control border border-border bg-background px-3.5 py-2.5 text-caption">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-text-primary">
                          Review &amp; Activation ({kycOk ? "Active on confirmed salary" : "Paused"})
                        </span>
                        <span className="font-semibold tabular-nums text-primary-text">
                          {parsedRulePreviewKobo !== null
                            ? formatNgn(parsedRulePreviewKobo)
                            : ruleMethod === "percentage" && ruleValue.trim()
                              ? `${ruleValue}%`
                              : "—"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-text-secondary">
                        Estimated, final amounts calculated by the server.
                      </p>
                    </div>
                  ) : null}

                  <div className="space-y-3 border-t border-border pt-4">
                    <Button
                      type="submit"
                      size="lg"
                      disabled={currentDestListEmpty}
                      className="h-12 w-full rounded-[12px] font-medium whitespace-nowrap"
                      loading={ruleMutation.isPending}
                      loadingText="Completing setup…"
                    >
                      {!kycOk ? <Lock className="h-4 w-4" aria-hidden="true" /> : null}
                      Complete Setup &amp; Launch Dashboard
                    </Button>
                    <div className="flex items-center justify-between text-caption">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorBanner(null);
                          setStep("beneficiary");
                        }}
                        className="inline-flex min-h-[24px] items-center px-2 py-1 font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text"
                      >
                        Go Back
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="inline-flex min-h-[24px] items-center px-2 py-1 font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text"
                      >
                        Skip for now
                      </button>
                    </div>
                  </div>
                </>
              )}
            </form>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
