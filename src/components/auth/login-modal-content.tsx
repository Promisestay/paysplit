"use client";

import * as React from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { PaySplitMark } from "@/components/brand/paysplit-logo";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/input";
import { AlertBanner } from "@/components/ui/alert-banner";
import { useSession } from "@/context/session-context";
import { useNavigationFeedback } from "@/context/navigation-feedback-context";
import { fetchWithTimeout } from "@/lib/api/client";
import { ApiError, normalizeError } from "@/lib/api/error-normalizer";
import { useSlowLoading, SlowRequestMessage } from "@/lib/hooks/use-slow-loading";
import { UserSchema, OnboardingSchema, parseLenient } from "@/lib/api/schemas/common";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().default(false),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginModalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionData } = useSession();
  const { startNavigation } = useNavigationFeedback();
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [incompleteEmail, setIncompleteEmail] = React.useState<string | null>(null);

  const reason = searchParams.get("reason");
  const nextPath = searchParams.get("next") ?? "/dashboard";

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  const rememberMe = watch("rememberMe");
  const isSlowSubmit = useSlowLoading(isSubmitting);

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    setIncompleteEmail(null);
    try {
      const res = await fetchWithTimeout("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const apiErr = new ApiError({
          statusCode: res.status,
          code: typeof data.code === "string" ? data.code : undefined,
          message:
            typeof data.message === "string" || Array.isArray(data.message)
              ? (data.message as string | string[])
              : "Unable to sign in",
        });
        if (apiErr.code === "ACCOUNT_SETUP_INCOMPLETE") {
          setIncompleteEmail(values.email);
        }
        const normalized = normalizeError(apiErr);
        if (normalized.fieldErrors?.email) {
          setError("email", { message: normalized.fieldErrors.email });
        }
        if (normalized.fieldErrors?.password) {
          setError("password", { message: normalized.fieldErrors.password });
        }
        setServerError(normalized);
        return;
      }

      const user = parseLenient(UserSchema, data.user ?? {}, "login.user");
      const onboarding = data.onboarding
        ? parseLenient(OnboardingSchema, data.onboarding, "login.onboarding")
        : null;
      setSessionData(user, onboarding);
      const target = nextPath.startsWith("/") ? nextPath : "/dashboard";
      startNavigation(target);
      router.replace(target);
    } catch (err) {
      setServerError(normalizeError(err));
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-center text-center">
        <PaySplitMark className="mb-4 h-9 w-9 text-ink" />
        <DialogPrimitive.Title className="text-page-title text-text-primary">
          Welcome back!
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mt-1.5 text-body text-text-secondary">
          Please enter your details to log in to your account
        </DialogPrimitive.Description>
      </div>

      {reason === "session_expired" ? (
        <AlertBanner
          tone="warning"
          title="Session expired"
          description="Please sign in again to continue."
          className="mb-4"
        />
      ) : null}

      {serverError ? (
        <AlertBanner
          tone="error"
          title={serverError.title}
          description={serverError.message}
          action={
            incompleteEmail ? (
              <Button asChild size="sm">
                <Link href={`/signup?step=verify&email=${encodeURIComponent(incompleteEmail)}`}>
                  Verify Email
                </Link>
              </Button>
            ) : undefined
          }
          className="mb-4"
        />
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field id="login-email" label="Email" required error={errors.email?.message}>
          {({ id, hasError, ...aria }) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              className="h-12"
              hasError={hasError}
              {...aria}
              {...register("email")}
            />
          )}
        </Field>

        <Field id="login-password" label="Password" required error={errors.password?.message}>
          {({ id, hasError, ...aria }) => (
            <div className="relative">
              <Input
                id={id}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="h-12 pr-10"
                hasError={hasError}
                {...aria}
                {...register("password")}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </Field>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label className="flex cursor-pointer items-center gap-2 text-body text-text-secondary">
            <Checkbox
              checked={rememberMe}
              onCheckedChange={(checked) => setValue("rememberMe", Boolean(checked))}
            />
            <span>Remember for 30 days</span>
          </label>
          <Link href="/forgot-password" className="text-button-sm font-medium text-primary-text hover:underline">
            Forgot password
          </Link>
        </div>

        <div className="mt-5 border-t border-border pt-5">
          <Button type="submit" size="lg" className="h-12 w-full" loading={isSubmitting} loadingText="Signing in…">
            Sign in
          </Button>
          <SlowRequestMessage visible={isSlowSubmit} className="mt-2 text-center" />
        </div>
      </form>

      <p className="mt-4 text-center text-body text-text-secondary">
        Don&apos;t have an account?{" "}
        <Link href="/signup" className="font-semibold text-primary-text underline underline-offset-2">
          Create one
        </Link>
      </p>
    </div>
  );
}
