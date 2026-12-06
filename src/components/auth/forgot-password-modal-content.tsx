"use client";

import * as React from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { PaySplitMark } from "@/components/brand/paysplit-logo";
import { OtpInput } from "@/components/auth/otp-input";
import { isStrongPassword, PasswordChecklist } from "@/components/auth/password-checklist";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { AlertBanner } from "@/components/ui/alert-banner";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";

const requestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

const resetSchema = z
  .object({
    newPassword: z.string().refine(isStrongPassword, "Password must meet all requirements"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

type ResetStep = "request" | "verify" | "reset" | "done";

export function ForgotPasswordModalContent() {
  const [step, setStep] = React.useState<ResetStep>("request");
  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const [showPass, setShowPass] = React.useState(false);
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);

  const emailForm = useForm<z.infer<typeof requestSchema>>({
    resolver: zodResolver(requestSchema),
    defaultValues: { email: "" },
  });

  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const newPassValue = resetForm.watch("newPassword");

  const handleRequest = async (values: z.infer<typeof requestSchema>) => {
    setServerError(null);
    try {
      await apiRequest("/auth/password/forgot", {
        method: "POST",
        body: JSON.stringify(values),
        skipUnauthorizedRedirect: true,
      });
      setEmail(values.email);
      setStep("verify");
    } catch (err) {
      setServerError(normalizeError(err));
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (code.length !== 6) {
      setServerError({
        kind: "client",
        title: "Enter 6-digit code",
        message: "Please enter the 6-digit reset code sent to your email.",
      });
      return;
    }
    setVerifying(true);
    try {
      await apiRequest("/auth/password/verify-code", {
        method: "POST",
        body: JSON.stringify({ email, code }),
        skipUnauthorizedRedirect: true,
      });
      setStep("reset");
    } catch (err) {
      setServerError(normalizeError(err));
    } finally {
      setVerifying(false);
    }
  };

  const handleReset = async (values: z.infer<typeof resetSchema>) => {
    setServerError(null);
    try {
      await apiRequest("/auth/password/reset", {
        method: "POST",
        body: JSON.stringify({ email, newPassword: values.newPassword }),
        skipUnauthorizedRedirect: true,
      });
      setStep("done");
    } catch (err) {
      setServerError(normalizeError(err));
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-center text-center">
        <PaySplitMark className="mb-4 h-9 w-9 text-ink" />
        <DialogPrimitive.Title className="text-page-title text-text-primary">
          Reset password
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mt-1.5 text-body text-text-secondary">
          {step === "request" && "Enter your registered email to receive a 6-digit reset code."}
          {step === "verify" && `Enter the 6-digit code sent to ${email}.`}
          {step === "reset" && "Create a new password for your PaySplit account."}
          {step === "done" && "Your password has been updated."}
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

      {step === "request" ? (
        <form onSubmit={emailForm.handleSubmit(handleRequest)} noValidate className="space-y-4">
          <Field
            id="forgot-email"
            label="Email"
            required
            error={emailForm.formState.errors.email?.message}
          >
            {({ id, hasError, ...aria }) => (
              <Input
                id={id}
                type="email"
                autoComplete="email"
                placeholder="Enter your email"
                className="h-12"
                hasError={hasError}
                {...aria}
                {...emailForm.register("email")}
              />
            )}
          </Field>
          <div className="mt-5 border-t border-border pt-5">
            <Button
              type="submit"
              size="lg"
              className="h-12 w-full"
              loading={emailForm.formState.isSubmitting}
              loadingText="Sending code…"
            >
              Send reset code
            </Button>
          </div>
        </form>
      ) : null}

      {step === "verify" ? (
        <form onSubmit={handleVerify} className="space-y-5">
          <OtpInput
            value={code}
            onChange={setCode}
            label="6-digit password reset code"
            hasError={Boolean(serverError)}
            disabled={verifying}
          />
          <Button
            type="submit"
            size="lg"
            className="h-12 w-full"
            loading={verifying}
            loadingText="Verifying…"
          >
            Verify reset code
          </Button>
        </form>
      ) : null}

      {step === "reset" ? (
        <form onSubmit={resetForm.handleSubmit(handleReset)} noValidate className="space-y-4">
          <Field
            id="reset-password"
            label="New password"
            required
            error={resetForm.formState.errors.newPassword?.message}
          >
            {({ id, hasError, ...aria }) => (
              <div className="relative">
                <Input
                  id={id}
                  type={showPass ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Enter new password"
                  className="h-12 pr-10"
                  hasError={hasError}
                  {...aria}
                  {...resetForm.register("newPassword")}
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

          <PasswordChecklist password={newPassValue} />

          <Field
            id="reset-confirm"
            label="Confirm new password"
            required
            error={resetForm.formState.errors.confirmPassword?.message}
          >
            {({ id, hasError, ...aria }) => (
              <Input
                id={id}
                type={showPass ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                className="h-12"
                hasError={hasError}
                {...aria}
                {...resetForm.register("confirmPassword")}
              />
            )}
          </Field>

          <div className="mt-5 border-t border-border pt-5">
            <Button
              type="submit"
              size="lg"
              className="h-12 w-full"
              loading={resetForm.formState.isSubmitting}
              loadingText="Updating password…"
            >
              Update password
            </Button>
          </div>
        </form>
      ) : null}

      {step === "done" ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-successBg text-status-success">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-body text-text-secondary">
            You can now sign in with your new password.
          </p>
          <div className="border-t border-border pt-5">
            <Button asChild size="lg" className="h-12 w-full">
              <Link href="/login">Back to Sign in</Link>
            </Button>
          </div>
        </div>
      ) : null}

      {step !== "done" ? (
        <p className="mt-4 text-center text-body text-text-secondary">
          Remembered your password?{" "}
          <Link href="/login" className="font-semibold text-primary-text underline underline-offset-2">
            Sign in
          </Link>
        </p>
      ) : null}
    </div>
  );
}
