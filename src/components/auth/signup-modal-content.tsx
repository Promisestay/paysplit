"use client";

import * as React from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Eye, EyeOff, ShieldCheck, Star } from "lucide-react";
import { useAuthDialog } from "@/components/auth/auth-dialog-backdrop";
import { PaySplitMark } from "@/components/brand/paysplit-logo";
import { OtpInput } from "@/components/auth/otp-input";
import { isStrongPassword, PasswordChecklist } from "@/components/auth/password-checklist";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { AlertBanner } from "@/components/ui/alert-banner";
import { fetchWithTimeout, apiRequest } from "@/lib/api/client";
import { ApiError, normalizeError } from "@/lib/api/error-normalizer";
import { useSession } from "@/context/session-context";
import { useNavigationFeedback } from "@/context/navigation-feedback-context";
import { useSlowLoading, SlowRequestMessage } from "@/lib/hooks/use-slow-loading";
import { OnboardingSchema, UserSchema, parseLenient } from "@/lib/api/schemas/common";

const step1Schema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().email("Enter a valid email address"),
});

const step3Schema = z
  .object({
    password: z.string().refine(isStrongPassword, "Password must satisfy all requirements"),
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

type Step1Values = z.infer<typeof step1Schema>;
type Step3Values = z.infer<typeof step3Schema>;
type SignupStep = "account" | "verify" | "password" | "welcome";

export function SignupModalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionData } = useSession();
  const { startNavigation } = useNavigationFeedback();
  const { setModalOptions } = useAuthDialog();

  const initialStepParam = searchParams.get("step");
  const initialEmailParam = searchParams.get("email") ?? "";

  const [step, setStep] = React.useState<SignupStep>(
    initialStepParam === "verify" && initialEmailParam ? "verify" : "account",
  );
  const [email, setEmail] = React.useState(initialEmailParam);
  const [firstName, setFirstName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [setupToken, setSetupToken] = React.useState("");
  const [cooldown, setCooldown] = React.useState(0);
  const [verifyPending, setVerifyPending] = React.useState(false);
  const [resendPending, setResendPending] = React.useState(false);
  const [showPass, setShowPass] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [duplicateEmail, setDuplicateEmail] = React.useState(false);
  const [infoNotice, setInfoNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (step === "welcome") {
      setModalOptions({
        maxWidthClass: "sm:max-w-[740px]",
        hideClose: true,
        lockClose: true,
      });
      return;
    }
    setModalOptions({
      maxWidthClass: "sm:max-w-[530px]",
      hideClose: false,
      lockClose: false,
    });
  }, [setModalOptions, step]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const step1Form = useForm<Step1Values>({
    resolver: zodResolver(step1Schema),
    defaultValues: { firstName: "", lastName: "", email: initialEmailParam },
  });

  const step3Form = useForm<Step3Values>({
    resolver: zodResolver(step3Schema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const passwordValue = step3Form.watch("password");
  const isStep1Slow = useSlowLoading(step1Form.formState.isSubmitting);
  const isVerifySlow = useSlowLoading(verifyPending);
  const isStep3Slow = useSlowLoading(step3Form.formState.isSubmitting);

  const handleStep1 = async (values: Step1Values) => {
    setServerError(null);
    setDuplicateEmail(false);
    setInfoNotice(null);
    try {
      const res = await apiRequest<{
        email?: string;
        resendAvailableInSeconds?: number;
        message?: string;
      }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify(values),
        skipUnauthorizedRedirect: true,
      });
      setFirstName(values.firstName);
      setEmail(res.email ?? values.email);
      setCooldown(typeof res.resendAvailableInSeconds === "number" ? res.resendAvailableInSeconds : 60);
      setStep("verify");
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        setDuplicateEmail(true);
      }
      const norm = normalizeError(err);
      if (norm.fieldErrors?.email) {
        step1Form.setError("email", { message: norm.fieldErrors.email });
      }
      if (norm.fieldErrors?.firstName) {
        step1Form.setError("firstName", { message: norm.fieldErrors.firstName });
      }
      if (norm.fieldErrors?.lastName) {
        step1Form.setError("lastName", { message: norm.fieldErrors.lastName });
      }
      setServerError(norm);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setInfoNotice(null);
    if (code.length !== 6) {
      setServerError({
        kind: "client",
        title: "Enter 6-digit code",
        message: "Please enter the full 6-digit verification code from your email.",
      });
      return;
    }

    setVerifyPending(true);
    try {
      const res = await apiRequest<{ setupToken?: string }>("/auth/email/verify", {
        method: "POST",
        body: JSON.stringify({ email, code }),
        skipUnauthorizedRedirect: true,
      });
      if (!res.setupToken) {
        throw new Error("Verification succeeded without setup token");
      }
      setSetupToken(res.setupToken);
      setStep("password");
    } catch (err) {
      setServerError(normalizeError(err));
    } finally {
      setVerifyPending(false);
    }
  };

  const handleResend = async () => {
    setServerError(null);
    setInfoNotice(null);
    setResendPending(true);
    try {
      const res = await apiRequest<{ message?: string; resendAvailableInSeconds?: number }>(
        "/auth/email/resend",
        {
          method: "POST",
          body: JSON.stringify({ email }),
          skipUnauthorizedRedirect: true,
        },
      );
      if (typeof res.resendAvailableInSeconds === "number") {
        setCooldown(res.resendAvailableInSeconds);
      }
      setInfoNotice(res.message ?? "A fresh verification code was sent if your signup is pending.");
    } catch (err) {
      setServerError(normalizeError(err));
    } finally {
      setResendPending(false);
    }
  };

  const handleSetPassword = async (values: Step3Values) => {
    setServerError(null);
    try {
      const res = await fetchWithTimeout("/api/auth/set-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          setupToken,
          password: values.password,
          confirmPassword: values.confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const apiErr = new ApiError({
          statusCode: res.status,
          code: typeof data.code === "string" ? data.code : undefined,
          message:
            typeof data.message === "string" || Array.isArray(data.message)
              ? (data.message as string | string[])
              : "Could not complete password setup",
        });
        setServerError(normalizeError(apiErr));
        return;
      }

      const user = parseLenient(UserSchema, data.user ?? { firstName, email }, "signup.user");
      const onboarding = data.onboarding
        ? parseLenient(OnboardingSchema, data.onboarding, "signup.onboarding")
        : null;
      setSessionData(user, onboarding);
      if (user.firstName) {
        setFirstName(user.firstName);
      }
      setStep("welcome");
    } catch (err) {
      setServerError(normalizeError(err));
    }
  };

  if (step === "welcome") {
    return (
      <div className="relative overflow-hidden text-center">
        <div
          aria-hidden="true"
          className="kyc-sunburst pointer-events-none mx-auto -mt-4 flex h-36 w-56 items-center justify-center"
        >
          <div className="kyc-check-circle flex h-24 w-24 items-center justify-center rounded-full shadow-lg">
            <Check className="h-11 w-11 text-white" strokeWidth={3} aria-hidden="true" />
          </div>
        </div>

        <DialogPrimitive.Title className="mt-2 text-page-title text-text-primary">
          Welcome to PaySplit{firstName ? `, ${firstName}` : ""}
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mx-auto mt-1.5 max-w-[540px] text-body text-text-secondary">
          Your account and security credentials are confirmed. Let&apos;s personalise your profile and set up your salary partitions in under 3 minutes.
        </DialogPrimitive.Description>

        <div className="mt-6 grid gap-3 text-left sm:grid-cols-2">
          <div className="rounded-card border border-border bg-surface p-4">
            <span className="inline-flex items-center gap-1 rounded-pill bg-background px-2.5 py-0.5 text-caption font-medium text-text-secondary">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              Step 1
            </span>
            <p className="mt-2.5 text-card-title font-semibold text-text-primary">
              Profile &amp; Identity Verification
            </p>
            <p className="mt-0.5 text-caption text-text-secondary">Biometric liveness</p>
          </div>
          <div className="rounded-card border border-border bg-surface p-4">
            <span className="inline-flex items-center gap-1 rounded-pill bg-background px-2.5 py-0.5 text-caption font-medium text-text-secondary">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              Step 2
            </span>
            <p className="mt-2.5 text-card-title font-semibold text-text-primary">
              Setup Checklist
            </p>
            <p className="mt-0.5 text-caption text-text-secondary">Income, wallets &amp; rules</p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row">
          <Button
            variant="outline"
            size="lg"
            className="h-12 flex-1"
            onClick={() => {
              startNavigation("/dashboard");
              router.replace("/dashboard");
            }}
          >
            Go to Dashboard
          </Button>
          <Button
            size="lg"
            className="h-12 flex-1"
            onClick={() => {
              startNavigation("/onboarding/kyc");
              router.replace("/onboarding/kyc");
            }}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Continue to KYC
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {step === "account" ? (
        <>
          <div className="mb-6 flex flex-col items-center text-center">
            <PaySplitMark className="mb-4 h-9 w-9 text-ink" />
            <DialogPrimitive.Title className="text-page-title text-text-primary">
              Create an account
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1.5 text-body text-text-secondary">
              Enter your details to create your account
            </DialogPrimitive.Description>
          </div>

          {serverError ? (
            <AlertBanner
              tone="error"
              title={duplicateEmail ? "Unable to register with this email" : serverError.title}
              description={
                duplicateEmail
                  ? "An account already exists with this email address. Sign in or reset your password instead."
                  : serverError.message
              }
              action={
                duplicateEmail ? (
                  <Button asChild size="sm">
                    <Link href="/login">Sign in</Link>
                  </Button>
                ) : undefined
              }
              className="mb-4"
            />
          ) : null}

          <form onSubmit={step1Form.handleSubmit(handleStep1)} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="signup-first-name"
                label="First Name"
                required
                error={step1Form.formState.errors.firstName?.message}
              >
                {({ id, hasError, ...aria }) => (
                  <Input
                    id={id}
                    autoComplete="given-name"
                    placeholder="Enter first name"
                    className="h-12"
                    hasError={hasError}
                    {...aria}
                    {...step1Form.register("firstName")}
                  />
                )}
              </Field>
              <Field
                id="signup-last-name"
                label="Last Name"
                required
                error={step1Form.formState.errors.lastName?.message}
              >
                {({ id, hasError, ...aria }) => (
                  <Input
                    id={id}
                    autoComplete="family-name"
                    placeholder="Enter last name"
                    className="h-12"
                    hasError={hasError}
                    {...aria}
                    {...step1Form.register("lastName")}
                  />
                )}
              </Field>
            </div>

            <Field
              id="signup-email"
              label="Email"
              required
              error={step1Form.formState.errors.email?.message}
            >
              {({ id, hasError, ...aria }) => (
                <Input
                  id={id}
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  className="h-12"
                  hasError={hasError}
                  {...aria}
                  {...step1Form.register("email")}
                />
              )}
            </Field>

            <div className="mt-5 border-t border-border pt-5">
              <Button
                type="submit"
                size="lg"
                className="h-12 w-full"
                loading={step1Form.formState.isSubmitting}
                loadingText="Creating account…"
              >
                Continue
              </Button>
              <SlowRequestMessage visible={isStep1Slow} className="mt-2 text-center" />
            </div>
          </form>

          <p className="mt-4 text-center text-body text-text-secondary">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-primary-text underline underline-offset-2">
              Sign in
            </Link>
          </p>
        </>
      ) : null}

      {step === "verify" ? (
        <>
          <div className="mb-6 flex flex-col items-center text-center">
            <PaySplitMark className="mb-4 h-9 w-9 text-ink" />
            <DialogPrimitive.Title className="text-page-title text-text-primary">
              Please check your email
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1.5 text-body text-text-secondary">
              We&apos;ve sent a code to <span className="font-medium text-text-primary">{email}</span>
            </DialogPrimitive.Description>
          </div>

          {serverError ? (
            <AlertBanner
              tone="error"
              title={serverError.title}
              description={serverError.message}
              className="mb-4"
            />
          ) : null}

          {infoNotice ? (
            <AlertBanner tone="info" title="Code update" description={infoNotice} className="mb-4" />
          ) : null}

          <form onSubmit={handleVerifyCode} className="space-y-5">
            <OtpInput
              value={code}
              onChange={setCode}
              hasError={Boolean(serverError)}
              disabled={verifyPending}
            />

            <p className="text-center text-body text-text-secondary">
              Didn&apos;t get a code?{" "}
              {cooldown > 0 ? (
                <span aria-live="polite" className="font-medium text-text-primary">
                  Resend available in {cooldown}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendPending}
                  className="font-medium text-primary-text underline underline-offset-2 disabled:opacity-50"
                >
                  {resendPending ? "Sending..." : "Click to resend"}
                </button>
              )}
            </p>

            <Button
              type="submit"
              size="lg"
              className="h-12 w-full"
              loading={verifyPending}
              loadingText="Verifying…"
            >
              Verify email
            </Button>
            <SlowRequestMessage visible={isVerifySlow} className="text-center" />
          </form>

          <p className="mt-4 text-center text-caption text-text-secondary">
            Codes expire and invalidate after 5 failed attempts.
          </p>
        </>
      ) : null}

      {step === "password" ? (
        <>
          <div className="mb-6 flex flex-col items-center text-center">
            <PaySplitMark className="mb-4 h-9 w-9 text-ink" />
            <DialogPrimitive.Title className="text-page-title text-text-primary">
              Create password
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1.5 text-body text-text-secondary">
              Email verified. Set a strong password to finish creating your PaySplit account.
            </DialogPrimitive.Description>
          </div>

          {serverError ? (
            <AlertBanner
              tone="error"
              title={serverError.title}
              description={serverError.message}
              action={
                serverError.statusCode === 401 ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setServerError(null);
                      setStep("verify");
                    }}
                  >
                    Resend code
                  </Button>
                ) : undefined
              }
              className="mb-4"
            />
          ) : null}

          <form onSubmit={step3Form.handleSubmit(handleSetPassword)} noValidate className="space-y-4">
            <Field
              id="signup-password"
              label="Password"
              required
              error={step3Form.formState.errors.password?.message}
            >
              {({ id, hasError, ...aria }) => (
                <div className="relative">
                  <Input
                    id={id}
                    type={showPass ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Create a strong password"
                    className="h-12 pr-10"
                    hasError={hasError}
                    {...aria}
                    {...step3Form.register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPass ? "Hide password" : "Show password"}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              )}
            </Field>

            <PasswordChecklist password={passwordValue} />

            <Field
              id="signup-confirm-password"
              label="Confirm password"
              required
              error={step3Form.formState.errors.confirmPassword?.message}
            >
              {({ id, hasError, ...aria }) => (
                <div className="relative">
                  <Input
                    id={id}
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    className="h-12 pr-10"
                    hasError={hasError}
                    {...aria}
                    {...step3Form.register("confirmPassword")}
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              )}
            </Field>

            <div className="mt-5 border-t border-border pt-5">
              <Button
                type="submit"
                size="lg"
                className="h-12 w-full"
                loading={step3Form.formState.isSubmitting}
                loadingText="Setting password…"
              >
                Complete Signup
              </Button>
              <SlowRequestMessage visible={isStep3Slow} className="mt-2 text-center" />
            </div>
          </form>
        </>
      ) : null}
    </div>
  );
}
