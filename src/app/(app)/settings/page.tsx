"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/controls";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState } from "@/components/ui/error-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { AlertBanner } from "@/components/ui/alert-banner";
import { SalaryAccountModal } from "@/components/dashboard/salary-account-modal";
import { PasswordChecklist, isStrongPassword } from "@/components/auth/password-checklist";
import { useSession } from "@/context/session-context";
import { apiRequest } from "@/lib/api/client";
import { ApiError, normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useIncome, useProfile, useSalaryAccount, useWallets } from "@/lib/api/hooks";
import { formatOrdinalDay } from "@/lib/money/dates";
import { formatNgn, koboToNairaString, toKobo } from "@/lib/money/kobo";
import {
  isKycApproved,
  normalizeKycStatusLabel,
  validatePhoneForCountry,
} from "@/lib/utils/mask";
import { cn } from "@/lib/utils/cn";

type ChannelKey = "email" | "push" | "sms";

interface ChannelToggles {
  salaryReceived: boolean;
  splitCompleted: boolean;
  transferUpdates: boolean;
  accountUpdates: boolean;
}

const DEFAULT_TOGGLES: ChannelToggles = {
  salaryReceived: true,
  splitCompleted: true,
  transferUpdates: true,
  accountUpdates: true,
};

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { user, onboarding, refreshSession } = useSession();

  const profileQuery = useProfile();
  const incomeQuery = useIncome();
  const salaryAccountQuery = useSalaryAccount();
  const walletsQuery = useWallets();

  const notifPrefsQuery = useQuery({
    queryKey: queryKeys.notificationPrefs,
    queryFn: () => apiRequest<Record<string, unknown>>("/users/me/notification-preferences"),
  });

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [profileNotice, setProfileNotice] = React.useState<string | null>(null);
  const [profileError, setProfileError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  const [employerName, setEmployerName] = React.useState("");
  const [monthlyAmount, setMonthlyAmount] = React.useState("");
  const [paydayDay, setPaydayDay] = React.useState("28");
  const [incomeNotice, setIncomeNotice] = React.useState<string | null>(null);
  const [incomeError, setIncomeError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  const [channelTab, setChannelTab] = React.useState<ChannelKey>("email");
  const [prefs, setPrefs] = React.useState<Record<ChannelKey, ChannelToggles>>({
    email: { ...DEFAULT_TOGGLES },
    push: { ...DEFAULT_TOGGLES },
    sms: { ...DEFAULT_TOGGLES },
  });
  const [prefsNotice, setPrefsNotice] = React.useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [passError, setPassError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [passNotice, setPassNotice] = React.useState<string | null>(null);
  const [passPending, setPassPending] = React.useState(false);

  const [copiedId, setCopiedId] = React.useState(false);
  const [accountModalOpen, setAccountModalOpen] = React.useState(false);

  const profileData = profileQuery.data ?? {};
  const profileUser = (
    typeof profileData.user === "object" && profileData.user !== null
      ? profileData.user
      : profileData
  ) as Record<string, unknown>;

  const kycStatus = String(
    profileUser.kycStatus ?? user?.kycStatus ?? onboarding?.kycStatus ?? "not_started",
  );
  const kycOk = isKycApproved(kycStatus);
  const countryCode = String(profileUser.countryCode ?? profileUser.country ?? user?.countryCode ?? "NG");

  React.useEffect(() => {
    if (!profileQuery.data) return;
    if (typeof profileUser.firstName === "string") setFirstName(profileUser.firstName);
    if (typeof profileUser.lastName === "string") setLastName(profileUser.lastName);
    if (typeof profileUser.phoneNumber === "string") setPhoneNumber(profileUser.phoneNumber);
  }, [profileQuery.data, profileUser.firstName, profileUser.lastName, profileUser.phoneNumber]);

  React.useEffect(() => {
    if (!incomeQuery.data) return;
    if (typeof incomeQuery.data.employerName === "string") setEmployerName(incomeQuery.data.employerName);
    if (typeof incomeQuery.data.monthlyAmount === "number") {
      setMonthlyAmount(koboToNairaString(incomeQuery.data.monthlyAmount));
    }
    if (typeof incomeQuery.data.paydayDay === "number") {
      setPaydayDay(String(incomeQuery.data.paydayDay));
    }
  }, [incomeQuery.data]);

  React.useEffect(() => {
    const rawContainer = notifPrefsQuery.data;
    if (!rawContainer) return;
    const raw = (
      typeof rawContainer.preferences === "object" && rawContainer.preferences !== null
        ? rawContainer.preferences
        : rawContainer
    ) as Record<string, unknown>;
    const readChannel = (key: ChannelKey): ChannelToggles => {
      const ch = (typeof raw[key] === "object" && raw[key] !== null ? raw[key] : {}) as Record<
        string,
        unknown
      >;
      return {
        salaryReceived: ch.salaryReceived !== undefined ? Boolean(ch.salaryReceived) : true,
        splitCompleted: ch.splitCompleted !== undefined ? Boolean(ch.splitCompleted) : true,
        transferUpdates: ch.transferUpdates !== undefined ? Boolean(ch.transferUpdates) : true,
        accountUpdates: ch.accountUpdates !== undefined ? Boolean(ch.accountUpdates) : true,
      };
    };
    setPrefs({
      email: readChannel("email"),
      push: readChannel("push"),
      sms: readChannel("sms"),
    });
  }, [notifPrefsQuery.data]);

  const updateProfileMutation = useMutation({
    mutationFn: () => {
      const localDigits = phoneNumber.replace(/^\+\d{1,4}/, "");
      const phoneCheck = validatePhoneForCountry(localDigits, countryCode);
      if (!phoneCheck.valid) {
        throw new ApiError({ statusCode: 422, message: phoneCheck.message ?? "Invalid phone number" });
      }
      const body: Record<string, string> = { phoneNumber: phoneNumber.trim() };
      if (!kycOk) {
        body.firstName = firstName.trim();
        body.lastName = lastName.trim();
      }
      return apiRequest("/users/me", {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      setProfileError(null);
      setProfileNotice("Personal details saved.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void refreshSession();
    },
    onError: (err) => {
      setProfileNotice(null);
      setProfileError(normalizeError(err));
    },
  });

  const updateIncomeMutation = useMutation({
    mutationFn: () =>
      apiRequest("/setup/income", {
        method: "PUT",
        body: JSON.stringify({
          employerName: employerName.trim(),
          monthlyAmount: toKobo(monthlyAmount),
          paydayDay: Number(paydayDay),
        }),
      }),
    onSuccess: () => {
      setIncomeError(null);
      setIncomeNotice("Expected salary schedule updated.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.setupIncome });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitRulesSummary });
    },
    onError: (err) => {
      setIncomeNotice(null);
      setIncomeError(normalizeError(err));
    },
  });

  const updatePrefsMutation = useMutation({
    mutationFn: (nextPrefs: Record<ChannelKey, ChannelToggles>) =>
      apiRequest("/users/me/notification-preferences", {
        method: "PUT",
        body: JSON.stringify(nextPrefs),
      }),
    onSuccess: () => {
      setPrefsNotice("Notification preferences saved.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.notificationPrefs });
    },
  });

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassNotice(null);

    if (!isStrongPassword(newPassword)) {
      setPassError({
        kind: "client",
        title: "Password requirements",
        message: "New password must meet all strength requirements.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError({
        kind: "client",
        title: "Passwords do not match",
        message: "Confirm password must match your new password.",
      });
      return;
    }

    setPassPending(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new ApiError({
          statusCode: res.status,
          code: typeof data.code === "string" ? data.code : undefined,
          message:
            typeof data.message === "string" || Array.isArray(data.message)
              ? (data.message as string | string[])
              : "Failed to change password",
        });
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPassNotice("Password updated. Other active sessions have been signed out.");
    } catch (err) {
      setPassError(normalizeError(err));
    } finally {
      setPassPending(false);
    }
  };

  if (profileQuery.isPending) {
    return <CardSkeleton rows={6} />;
  }

  if (profileQuery.isError) {
    return (
      <ErrorState
        error={normalizeError(profileQuery.error)}
        onRetry={() => void profileQuery.refetch()}
      />
    );
  }

  const salaryAccount = salaryAccountQuery.data;
  const accountId = String(profileData.accountId ?? profileUser.id ?? user?.id ?? "—");
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || "PaySplit User";
  const tierLabel = profileUser.tier ? `Tier ${profileUser.tier}` : "Tier 1";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-page-title text-text-primary">
          Profile &amp; Settings
        </h1>
        <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
          <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
            Dashboard
          </Link>{" "}
          / <span>Profile &amp; Settings</span>
        </nav>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          <Card tint>
            <CardContent className="space-y-4 p-5">
              <div>
                <p className="text-body-lg font-semibold text-text-primary">{fullName}</p>
                <p className="text-caption text-text-secondary">{tierLabel}</p>
              </div>
              <div className="space-y-2 border-t border-border pt-3 text-caption">
                <div className="flex items-center justify-between">
                  <span className="text-text-secondary">Account ID</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(accountId).catch(() => undefined);
                      setCopiedId(true);
                      window.setTimeout(() => setCopiedId(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 tabular-nums font-medium text-text-primary"
                  >
                    {accountId.slice(0, 14)}
                    {copiedId ? <Check className="h-3.5 w-3.5 text-status-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-text-secondary">KYC Status</span>
                  <StatusBadge status={kycStatus} labelOverride={normalizeKycStatusLabel(kycStatus)} />
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href="/onboarding/kyc">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {kycOk ? "View Verification Status" : "Complete / Resume KYC"}
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Salary Account Details</CardTitle>
              <Button variant="outline" size="sm" onClick={() => setAccountModalOpen(true)}>
                Manage
              </Button>
            </CardHeader>
            <CardContent className="space-y-2 text-caption">
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Status</span>
                <StatusBadge status={salaryAccount?.status ?? "not_issued"} />
              </div>
              {salaryAccount?.accountNumber ? (
                <>
                  <p className="text-body-lg font-semibold tabular-nums text-text-primary">
                    {salaryAccount.accountNumber}
                  </p>
                  <p className="text-text-secondary">
                    {salaryAccount.accountName} · {salaryAccount.bankName}
                  </p>
                </>
              ) : (
                <p className="text-text-secondary">
                  Virtual salary account details appear once KYC is approved and provisioning succeeds.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Wallets</CardTitle>
              <Link href="/destinations?tab=wallets" className="text-button-sm text-primary-text hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent className="space-y-2 text-caption">
              {(walletsQuery.data ?? []).length === 0 ? (
                <p className="text-text-secondary">No Wallets created yet.</p>
              ) : (
                walletsQuery.data!.slice(0, 3).map((w) => (
                  <Link
                    key={w.id}
                    href={`/destinations/wallets/${w.id}`}
                    className="flex justify-between rounded-control border border-border p-2.5 hover:bg-background"
                  >
                    <span className="font-medium text-text-primary">{w.name}</span>
                    <span className="font-semibold text-text-primary">{formatNgn(w.balance ?? 0)}</span>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Personal Details</CardTitle>
              {kycOk ? (
                <span className="inline-flex items-center gap-1 text-caption text-text-secondary">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Name locked after KYC approval
                </span>
              ) : null}
            </CardHeader>
            <CardContent>
              {profileError ? (
                <AlertBanner
                  tone="error"
                  title={profileError.title}
                  description={profileError.message}
                  className="mb-4"
                />
              ) : null}
              {profileNotice ? (
                <AlertBanner tone="success" title="Saved" description={profileNotice} className="mb-4" />
              ) : null}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateProfileMutation.mutate();
                }}
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="set-first" label="First Name">
                    {({ id }) => (
                      <Input
                        id={id}
                        disabled={kycOk}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field id="set-last" label="Last Name">
                    {({ id }) => (
                      <Input
                        id={id}
                        disabled={kycOk}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="set-email" label="Email Address">
                    {({ id }) => (
                      <Input
                        id={id}
                        disabled
                        value={String(profileUser.email ?? user?.email ?? "")}
                      />
                    )}
                  </Field>
                  <Field id="set-phone" label="Phone Number" hint={`Validated for country: ${countryCode}`}>
                    {({ id }) => (
                      <Input
                        id={id}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  loading={updateProfileMutation.isPending}
                  loadingText="Saving…"
                >
                  Save Personal Details
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Salary Income Source &amp; Expected Payday</CardTitle>
            </CardHeader>
            <CardContent>
              {incomeError ? (
                <AlertBanner
                  tone="error"
                  title={incomeError.title}
                  description={incomeError.message}
                  className="mb-4"
                />
              ) : null}
              {incomeNotice ? (
                <AlertBanner tone="success" title="Saved" description={incomeNotice} className="mb-4" />
              ) : null}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateIncomeMutation.mutate();
                }}
                className="space-y-4"
              >
                <Field id="set-employer" label="Employer Name" required>
                  {({ id }) => (
                    <Input
                      id={id}
                      required
                      value={employerName}
                      onChange={(e) => setEmployerName(e.target.value)}
                    />
                  )}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="set-salary" label="Expected Monthly Salary (₦)" required>
                    {({ id }) => (
                      <Input
                        id={id}
                        required
                        inputMode="decimal"
                        value={monthlyAmount}
                        onChange={(e) => setMonthlyAmount(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field
                    id="set-payday"
                    label="Expected Payday Day of Month (1-31)"
                    required
                    hint="Expected date is an estimate only; automatic splits run only after confirmed salary."
                  >
                    {({ id }) => (
                      <Select value={paydayDay} onValueChange={setPaydayDay}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                            <SelectItem key={d} value={String(d)}>
                              {formatOrdinalDay(d)} of month
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  loading={updateIncomeMutation.isPending}
                  loadingText="Saving…"
                >
                  Save Expected Salary Settings
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Notification Preferences</CardTitle>
              <div className="inline-flex rounded-control border border-border bg-background p-0.5 text-button-sm">
                {([
                  ["email", "Email (Active)"],
                  ["push", "Push (Saved)"],
                  ["sms", "SMS (Saved)"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setChannelTab(key)}
                    className={cn(
                      "min-h-[28px] rounded-control px-2.5 py-1 font-medium",
                      channelTab === key ? "bg-ink text-white" : "text-text-secondary",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {channelTab !== "email" ? (
                <p className="text-caption text-text-secondary">
                  Email notifications are delivered today; Push and SMS preferences are saved for future channel rollout.
                </p>
              ) : null}
              {prefsNotice ? (
                <AlertBanner tone="success" title="Preferences saved" description={prefsNotice} />
              ) : null}

              <div className="space-y-3">
                <p className="text-table-header font-semibold uppercase tracking-wide text-text-secondary">
                  Optional Activity Notifications
                </p>
                {([
                  ["salaryReceived", "Salary received & monthly summary"],
                  ["splitCompleted", "Split execution completed or partial"],
                  ["transferUpdates", "Beneficiary transfer receipts & failure alerts"],
                  ["accountUpdates", "Optional account & feature updates"],
                ] as const).map(([field, label]) => (
                  <div key={field} className="flex items-center justify-between gap-3 py-1 text-caption">
                    <span className="text-text-primary">{label}</span>
                    <Switch
                      aria-label={`${label} (${channelTab})`}
                      checked={prefs[channelTab][field]}
                      onCheckedChange={(checked) => {
                        const next = {
                          ...prefs,
                          [channelTab]: { ...prefs[channelTab], [field]: Boolean(checked) },
                        };
                        setPrefs(next);
                        setPrefsNotice(null);
                        updatePrefsMutation.mutate(next);
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-table-header font-semibold uppercase tracking-wide text-text-secondary">
                  Mandatory Security &amp; Service Notices (Always On)
                </p>
                <div className="flex items-center justify-between text-caption text-text-secondary">
                  <span>Email verification, KYC results, password changes &amp; compliance notices</span>
                  <Switch checked disabled aria-label="Mandatory security notices always enabled" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Security &amp; Password</CardTitle>
            </CardHeader>
            <CardContent>
              {passError ? (
                <AlertBanner
                  tone="error"
                  title={passError.title}
                  description={passError.message}
                  className="mb-4"
                />
              ) : null}
              {passNotice ? (
                <AlertBanner tone="success" title="Password updated" description={passNotice} className="mb-4" />
              ) : null}
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <Field id="cur-pass" label="Current Password" required>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  )}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="new-pass" label="New Password" required>
                    {({ id }) => (
                      <Input
                        id={id}
                        type="password"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field id="conf-pass" label="Confirm New Password" required>
                    {({ id }) => (
                      <Input
                        id={id}
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <PasswordChecklist password={newPassword} />
                <p className="text-caption text-text-secondary">
                  Changing your password automatically signs out all other active devices.
                </p>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  loading={passPending}
                  loadingText="Updating password…"
                >
                  Change Password
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <SalaryAccountModal
        open={accountModalOpen}
        onOpenChange={setAccountModalOpen}
        salaryAccount={salaryAccount}
        kycApproved={kycOk}
      />
    </div>
  );
}
