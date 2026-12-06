"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Check,
  Clock,
  FileUp,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { AlertBanner } from "@/components/ui/alert-banner";
import { CardSkeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { OtpInput } from "@/components/auth/otp-input";
import { useSession } from "@/context/session-context";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import { queryKeys, useCountries, useKycStatus, useSetupProgress } from "@/lib/api/hooks";
import { cn } from "@/lib/utils/cn";
import {
  formatE164Phone,
  isKycApproved,
  maskIdentifier,
  normalizeKycStatusLabel,
  validatePhoneForCountry,
} from "@/lib/utils/mask";

type StepKey = "profile" | "identity" | "liveness";

const STEPS: { key: StepKey; label: string; description: string }[] = [
  { key: "profile", label: "Profile Basics", description: "Country and mobile number" },
  { key: "identity", label: "Identity Verification", description: "Government-issued ID" },
  { key: "liveness", label: "Biometrics Liveness", description: "Live selfie check" },
];

function deriveInitialStep(kycData: Record<string, unknown> | undefined): StepKey {
  if (!kycData) return "profile";
  const current = String(kycData.currentStep ?? "").toLowerCase();
  if (current.includes("liveness") || current.includes("selfie") || current === "3") {
    return "liveness";
  }
  if (current.includes("identity") || current === "2") {
    return "identity";
  }
  const steps = (typeof kycData.steps === "object" && kycData.steps !== null ? kycData.steps : {}) as Record<
    string,
    Record<string, unknown> | undefined
  >;
  const profileDone =
    Boolean(steps.profile?.completed) ||
    String(steps.profile?.status ?? "").toLowerCase() === "completed" ||
    Boolean(kycData.profileCompleted);
  const identityStatus = String(steps.identity?.status ?? "").toLowerCase();
  const identityDone =
    identityStatus === "passed" ||
    identityStatus === "completed" ||
    identityStatus === "approved" ||
    Boolean(kycData.identityCompleted);

  if (profileDone && identityDone) return "liveness";
  if (profileDone) return "identity";
  return "profile";
}

export default function KycPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, refreshSession } = useSession();

  const countriesQuery = useCountries();
  const kycQuery = useKycStatus();
  const setupProgressQuery = useSetupProgress();

  const [activeStep, setActiveStep] = React.useState<StepKey>("profile");
  const [stepInitialized, setStepInitialized] = React.useState(false);

  const [countryCode, setCountryCode] = React.useState("NG");
  const [phoneInput, setPhoneInput] = React.useState("");
  const [phoneError, setPhoneError] = React.useState<string | undefined>();
  const [profileSaving, setProfileSaving] = React.useState(false);

  const [ngMethod, setNgMethod] = React.useState<"bvn" | "nin">("bvn");
  const [ngIdNumber, setNgIdNumber] = React.useState("");
  const [ngCodeRequired, setNgCodeRequired] = React.useState(false);
  const [ngVerifyCode, setNgVerifyCode] = React.useState("");
  const [ngChallengeRef, setNgChallengeRef] = React.useState<string | null>(null);
  const [identitySaving, setIdentitySaving] = React.useState(false);
  const [submittedMethodLabel, setSubmittedMethodLabel] = React.useState<string>("BVN");

  const [intlDocType, setIntlDocType] = React.useState<"passport" | "drivers_license">("passport");
  const [frontFile, setFrontFile] = React.useState<File | null>(null);
  const [backFile, setBackFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | undefined>();
  const [extraFields, setExtraFields] = React.useState<Record<string, string>>({});

  const [cameraStage, setCameraStage] = React.useState<
    "instructions" | "active" | "preview" | "denied" | "no_camera"
  >("instructions");
  const [cameraStatusText, setCameraStatusText] = React.useState("Camera not started yet.");
  const [capturedBlob, setCapturedBlob] = React.useState<Blob | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = React.useState<string | null>(null);
  const [livenessSaving, setLivenessSaving] = React.useState(false);

  const [stepError, setStepError] = React.useState<ReturnType<typeof normalizeError> | null>(null);
  const [resultModal, setResultModal] = React.useState<{
    open: boolean;
    status: string;
    message: string;
    methodUsed: string;
  }>({ open: false, status: "", message: "", methodUsed: "BVN" });

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const frontInputRef = React.useRef<HTMLInputElement | null>(null);
  const backInputRef = React.useRef<HTMLInputElement | null>(null);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      stopCamera();
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
    };
  }, [stopCamera, capturedPreviewUrl]);

  React.useEffect(() => {
    if (!kycQuery.data || stepInitialized) return;
    const data = kycQuery.data;
    const stepsObj = (typeof data.steps === "object" && data.steps !== null ? data.steps : {}) as Record<
      string,
      Record<string, unknown> | undefined
    >;
    const savedCountry =
      typeof stepsObj.profile?.countryCode === "string"
        ? stepsObj.profile.countryCode
        : typeof data.country === "string"
          ? data.country
          : typeof data.countryCode === "string"
            ? data.countryCode
            : user?.countryCode ?? "NG";
    if (savedCountry) {
      setCountryCode(savedCountry.toUpperCase());
    }
    const savedPhone =
      typeof stepsObj.profile?.phoneNumber === "string"
        ? stepsObj.profile.phoneNumber
        : typeof data.phoneNumber === "string"
          ? data.phoneNumber
          : "";
    if (savedPhone) {
      setPhoneInput(savedPhone.replace(/^\+\d{1,4}/, ""));
    }
    setActiveStep(deriveInitialStep(data));
    setStepInitialized(true);
  }, [kycQuery.data, stepInitialized, user?.countryCode]);

  const countries = React.useMemo(() => countriesQuery.data ?? [], [countriesQuery.data]);
  const selectedCountry = React.useMemo(
    () => countries.find((c) => c.code === countryCode) ?? countries[0],
    [countries, countryCode],
  );

  const kycData = kycQuery.data;
  const kycSteps = (typeof kycData?.steps === "object" && kycData.steps !== null ? kycData.steps : {}) as Record<
    string,
    Record<string, unknown> | undefined
  >;
  const overallStatus = String(
    kycData?.kycStatus ?? kycData?.status ?? kycData?.overallStatus ?? user?.kycStatus ?? "not_started",
  );
  const statusReason =
    typeof kycSteps.liveness?.failureReason === "string"
      ? kycSteps.liveness.failureReason
      : typeof kycSteps.identity?.failureReason === "string"
        ? kycSteps.identity.failureReason
        : typeof kycData?.reason === "string"
          ? kycData.reason
          : typeof kycData?.failureReason === "string"
            ? kycData.failureReason
            : null;
  const maskedIdOnFile =
    typeof kycSteps.identity?.maskedIdNumber === "string"
      ? kycSteps.identity.maskedIdNumber
      : typeof kycData?.maskedIdNumber === "string"
        ? kycData.maskedIdNumber
        : typeof kycData?.idNumberMasked === "string"
          ? kycData.idNumberMasked
          : null;
  const attemptsRemaining =
    typeof kycSteps.identity?.attemptsRemaining === "number"
      ? kycSteps.identity.attemptsRemaining
      : typeof kycData?.attemptsRemaining === "number"
        ? kycData.attemptsRemaining
        : null;
  const requiredJurisdictionFields = Array.isArray(kycData?.requiredFields)
    ? (kycData.requiredFields as Array<{ name: string; label?: string; type?: string; required?: boolean }>)
    : [];

  const isNigeria = (selectedCountry?.region ?? (countryCode === "NG" ? "nigeria" : "international")) === "nigeria";

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);
    setPhoneError(undefined);

    const check = validatePhoneForCountry(phoneInput, countryCode);
    if (!check.valid) {
      setPhoneError(check.message);
      return;
    }

    const dialCode = selectedCountry?.dialCode ?? "+234";
    const fullPhone = formatE164Phone(phoneInput, dialCode);

    setProfileSaving(true);
    try {
      await apiRequest("/kyc/profile", {
        method: "PUT",
        body: JSON.stringify({
          countryCode,
          phoneNumber: fullPhone,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.kycStatus });
      await refreshSession();
      setActiveStep("identity");
    } catch (err) {
      setStepError(normalizeError(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const handleNigeriaIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    if (ngCodeRequired) {
      if (ngVerifyCode.length < 4) {
        setStepError({
          kind: "client",
          title: "Verification code required",
          message: "Enter the verification code sent to complete identity verification.",
        });
        return;
      }
      setIdentitySaving(true);
      try {
        await apiRequest("/kyc/identity/nigeria", {
          method: "POST",
          body: JSON.stringify({
            method: ngMethod,
            idNumber: ngIdNumber.trim(),
            code: ngVerifyCode,
            challengeRef: ngChallengeRef ?? undefined,
          }),
        });
        setSubmittedMethodLabel(ngMethod.toUpperCase());
        setNgCodeRequired(false);
        await queryClient.invalidateQueries({ queryKey: queryKeys.kycStatus });
        setActiveStep("liveness");
      } catch (err) {
        setStepError(normalizeError(err));
      } finally {
        setIdentitySaving(false);
      }
      return;
    }

    const digits = ngIdNumber.replace(/\D/g, "");
    if (digits.length !== 11) {
      setStepError({
        kind: "client",
        title: `Invalid ${ngMethod.toUpperCase()}`,
        message: `Your ${ngMethod.toUpperCase()} must be exactly 11 digits.`,
      });
      return;
    }

    setIdentitySaving(true);
    try {
      const res = await apiRequest<Record<string, unknown>>("/kyc/identity/nigeria", {
        method: "POST",
        body: JSON.stringify({ method: ngMethod, idNumber: digits }),
      });
      setSubmittedMethodLabel(ngMethod.toUpperCase());
      if (res.requiresCode || res.otpRequired || res.nextStep === "verify_code") {
        setNgCodeRequired(true);
        setNgChallengeRef(typeof res.challengeRef === "string" ? res.challengeRef : null);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.kycStatus });
      setActiveStep("liveness");
    } catch (err) {
      setStepError(normalizeError(err));
    } finally {
      setIdentitySaving(false);
    }
  };

  const validateDocFile = (file: File | null): string | undefined => {
    if (!file) return undefined;
    const okType = ["image/png", "image/jpeg", "image/jpg"].includes(file.type);
    if (!okType) return "Only PNG or JPG images are supported.";
    if (file.size > 2 * 1024 * 1024) return "File size must be 2MB or less.";
    return undefined;
  };

  const handleFilePick = (side: "front" | "back", file: File | null) => {
    setFileError(undefined);
    if (!file) return;
    const err = validateDocFile(file);
    if (err) {
      setFileError(err);
      return;
    }
    if (side === "front") setFrontFile(file);
    else setBackFile(file);
  };

  const handleInternationalIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);
    setFileError(undefined);

    if (!frontFile) {
      setFileError("Please upload the front image of your identity document.");
      return;
    }

    const formData = new FormData();
    formData.append("documentType", intlDocType);
    formData.append("front", frontFile);
    if (backFile) {
      formData.append("back", backFile);
    }
    Object.entries(extraFields).forEach(([k, v]) => {
      if (v.trim()) formData.append(k, v.trim());
    });

    setIdentitySaving(true);
    try {
      await apiRequest("/kyc/identity/international", {
        method: "POST",
        body: formData,
      });
      setSubmittedMethodLabel(intlDocType === "passport" ? "Passport" : "Driver's License");
      await queryClient.invalidateQueries({ queryKey: queryKeys.kycStatus });
      setActiveStep("liveness");
    } catch (err) {
      setStepError(normalizeError(err));
    } finally {
      setIdentitySaving(false);
    }
  };

  const startCamera = async () => {
    setStepError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraStage("no_camera");
      setCameraStatusText("No camera was detected on this device or browser.");
      return;
    }
    try {
      setCameraStatusText("Requesting camera access...");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraStage("active");
      setCameraStatusText("Camera active. Position your face inside the oval and select Take shot.");
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      }, 50);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setCameraStage("no_camera");
        setCameraStatusText("No camera device found.");
      } else {
        setCameraStage("denied");
        setCameraStatusText("Camera permission was denied. Enable camera access and retry.");
      }
    }
  };

  const handleCaptureShot = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
        const url = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setCapturedPreviewUrl(url);
        stopCamera();
        setCameraStage("preview");
        setCameraStatusText("Photo captured. Review and submit or retake.");
      },
      "image/jpeg",
      0.88,
    );
  };

  const handleSubmitLiveness = async () => {
    if (!capturedBlob) return;
    if (capturedBlob.size > 2 * 1024 * 1024) {
      setStepError({
        kind: "client",
        title: "Selfie file too large",
        message: "Captured photo exceeds the 2MB limit. Please retake.",
      });
      return;
    }

    setStepError(null);
    setLivenessSaving(true);
    try {
      const formData = new FormData();
      formData.append("selfie", capturedBlob, "liveness-selfie.jpg");
      const res = await apiRequest<Record<string, unknown>>("/kyc/liveness", {
        method: "POST",
        body: formData,
      });

      await queryClient.invalidateQueries({ queryKey: queryKeys.kycStatus });
      await queryClient.invalidateQueries({ queryKey: queryKeys.salaryAccount });
      await queryClient.invalidateQueries({ queryKey: queryKeys.setupProgress });
      await queryClient.refetchQueries({ queryKey: queryKeys.setupProgress });
      await refreshSession();

      const nextStatus = String(res.status ?? res.kycStatus ?? "approved");
      const rawMethod =
        typeof res.method === "string"
          ? res.method
          : typeof res.identityMethod === "string"
            ? res.identityMethod
            : typeof kycSteps.identity?.method === "string"
              ? kycSteps.identity.method
              : typeof kycData?.method === "string"
                ? kycData.method
                : submittedMethodLabel;
      const methodLabel =
        rawMethod.toLowerCase() === "bvn"
          ? "BVN"
          : rawMethod.toLowerCase() === "nin"
            ? "NIN"
            : rawMethod || submittedMethodLabel;

      const msg = isKycApproved(nextStatus)
        ? `Your ${methodLabel} and liveness check have been authenticated by the provider.`
        : typeof res.message === "string"
          ? res.message
          : "Your submission has been received and is awaiting review.";

      setResultModal({ open: true, status: nextStatus, message: msg, methodUsed: methodLabel });
    } catch (err) {
      setStepError(normalizeError(err));
    } finally {
      setLivenessSaving(false);
    }
  };

  if (countriesQuery.isPending || kycQuery.isPending) {
    return (
      <div className="space-y-4">
        <CardSkeleton rows={4} />
      </div>
    );
  }

  if (countriesQuery.isError) {
    return (
      <ErrorState
        error={normalizeError(countriesQuery.error)}
        onRetry={() => void countriesQuery.refetch()}
      />
    );
  }

  if (kycQuery.isError) {
    return <ErrorState error={normalizeError(kycQuery.error)} onRetry={() => void kycQuery.refetch()} />;
  }

  const activeIdx = STEPS.findIndex((s) => s.key === activeStep);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-text-primary">Complete KYC</h1>
          <nav aria-label="Breadcrumb" className="mt-1 text-caption text-text-secondary">
            <Link href="/dashboard" className="text-primary-text underline underline-offset-2">
              Dashboard
            </Link>{" "}
            / <span>Onboarding</span>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-caption text-text-secondary">Status:</span>
          <StatusBadge status={overallStatus} labelOverride={normalizeKycStatusLabel(overallStatus)} />
        </div>
      </div>

      {isKycApproved(overallStatus) ? (
        <AlertBanner
          tone="success"
          title="Identity verification approved"
          description={`Your ${maskedIdOnFile ? `ID (${maskIdentifier(maskedIdOnFile, 4)})` : "identity"} and liveness checks are verified. Your PaySplit financial features are unlocked.`}
          action={
            <Button asChild size="sm">
              <Link href="/dashboard">Return to Dashboard</Link>
            </Button>
          }
        />
      ) : null}

      {!isKycApproved(overallStatus) &&
      (overallStatus.toLowerCase().includes("pending") ||
        overallStatus.toLowerCase().includes("action") ||
        overallStatus.toLowerCase().includes("reject") ||
        overallStatus.toLowerCase().includes("reverification") ||
        overallStatus.toLowerCase().includes("re_verification")) ? (
        <AlertBanner
          tone={overallStatus.toLowerCase().includes("pending") ? "warning" : "error"}
          title={`KYC status: ${normalizeKycStatusLabel(overallStatus)}`}
          description={
            statusReason ??
            (overallStatus.toLowerCase().includes("pending")
              ? "Your submission is currently under review. Restricted financial actions stay disabled until final approval."
              : "Please review and resubmit the required verification details below.")
          }
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="kpi-tint lg:col-span-4">
          <CardContent className="flex h-full flex-col justify-between p-6">
            <div>
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-card bg-surface text-primary-text shadow-sm">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <ol aria-label="KYC steps" className="space-y-4">
                {STEPS.map((s, idx) => {
                  const isDone = idx < activeIdx || isKycApproved(overallStatus);
                  const isCurrent = idx === activeIdx && !isKycApproved(overallStatus);
                  return (
                    <li key={s.key}>
                      <button
                        type="button"
                        disabled={idx > activeIdx && !isKycApproved(overallStatus)}
                        aria-current={isCurrent ? "step" : undefined}
                        onClick={() => {
                          setStepError(null);
                          setActiveStep(s.key);
                        }}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-control p-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                          isCurrent && "bg-surface shadow-sm",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-label font-semibold",
                            isDone
                              ? "border-ink bg-ink text-white"
                              : isCurrent
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-surface text-text-secondary",
                          )}
                        >
                          {isDone ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
                        </span>
                        <div>
                          <p
                            className={cn(
                              "text-card-title",
                              isCurrent ? "text-primary-text" : "text-text-primary",
                            )}
                          >
                            {s.label}
                          </p>
                          <p className="text-caption text-text-secondary">
                            {isDone ? "Completed" : isCurrent ? "Current step" : s.description}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="mt-8 rounded-control border border-border bg-surface/80 p-3 text-caption text-text-secondary">
              {maskedIdOnFile ? (
                <p className="mb-1 font-medium text-text-primary">
                  ID on file: <span className="tabular-nums">{maskIdentifier(maskedIdOnFile, 4)}</span>
                </p>
              ) : null}
              <p>
                {activeStep === "profile" &&
                  "Your country and mobile number determine the verification requirements for your account."}
                {activeStep === "identity" &&
                  "Your identity details are transmitted over encrypted TLS directly to the verification provider."}
                {activeStep === "liveness" &&
                  "Your selfie is matched only against your submitted government identity record."}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardContent className="p-6">
            <div className="mb-6 flex items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                {activeIdx > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setStepError(null);
                      setActiveStep(STEPS[activeIdx - 1]!.key);
                    }}
                    className="text-button-sm text-text-secondary hover:text-text-primary"
                  >
                    &lt; Previous
                  </button>
                ) : (
                  <span className="text-caption text-text-secondary">Step 1 of 3</span>
                )}
              </div>
              {activeStep !== "profile" ? (
                <Link href="/dashboard" className="text-button-sm text-primary-text hover:underline">
                  Continue later &gt;
                </Link>
              ) : null}
            </div>

            {stepError ? (
              <AlertBanner
                tone="error"
                title={stepError.title}
                description={`${stepError.message}${stepError.nextAction ? ` ${stepError.nextAction}` : ""}`}
                className="mb-5"
              />
            ) : null}

            {activeStep === "profile" ? (
              <form onSubmit={handleSaveProfile} noValidate className="space-y-5">
                <div>
                  <h2 className="text-modal-title font-semibold text-text-primary">Profile Basics</h2>
                  <p className="mt-1 text-caption text-text-secondary">
                    Select your operating country and mobile number. Both are required to continue.
                  </p>
                </div>

                <Field id="kyc-country" label="Country" required>
                  {({ id }) => (
                    <Select value={countryCode} onValueChange={setCountryCode}>
                      <SelectTrigger id={id}>
                        <SelectValue placeholder="Select country" />
                      </SelectTrigger>
                      <SelectContent>
                        {countries.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.name} ({c.currency})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>

                <Field
                  id="kyc-phone"
                  label="Mobile Phone Number"
                  required
                  error={phoneError}
                  hint={`Selected country code: ${selectedCountry?.dialCode ?? "+234"}`}
                >
                  {({ id, hasError, ...aria }) => (
                    <div className="flex gap-2">
                      <div className="flex h-10 items-center rounded-control border border-border bg-background px-3 text-card-title text-text-primary">
                        {selectedCountry?.dialCode ?? "+234"}
                      </div>
                      <Input
                        id={id}
                        type="tel"
                        autoComplete="tel-national"
                        placeholder={countryCode === "NG" ? "803 456 7890" : "Enter phone number"}
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        hasError={hasError}
                        {...aria}
                      />
                    </div>
                  )}
                </Field>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={profileSaving}
                  loadingText="Saving…"
                >
                  Continue
                </Button>
              </form>
            ) : null}

            {activeStep === "identity" && isNigeria ? (
              <form onSubmit={handleNigeriaIdentity} noValidate className="space-y-5">
                <div>
                  <h2 className="text-modal-title font-semibold text-text-primary">
                    Nigeria Identity Verification
                  </h2>
                  <p className="mt-1 text-caption text-text-secondary">
                    Choose either your BVN or NIN to verify your identity. Providing one is enough.
                  </p>
                  {attemptsRemaining !== null ? (
                    <p className="mt-1 text-label text-text-primary">
                      Attempts remaining today: {attemptsRemaining}
                    </p>
                  ) : null}
                </div>

                {!ngCodeRequired ? (
                  <>
                    <div className="space-y-2">
                      <span className="block text-label text-text-primary">
                        Select Identity Verification Method *
                      </span>
                      <div className="inline-flex rounded-control border border-border bg-background p-1">
                        <button
                          type="button"
                          onClick={() => setNgMethod("bvn")}
                          className={cn(
                            "rounded-control px-3 py-1.5 text-button-sm",
                            ngMethod === "bvn" ? "bg-surface text-text-primary shadow-sm" : "text-text-secondary",
                          )}
                        >
                          Bank Verification Number (BVN)
                        </button>
                        <button
                          type="button"
                          onClick={() => setNgMethod("nin")}
                          className={cn(
                            "rounded-control px-3 py-1.5 text-button-sm",
                            ngMethod === "nin" ? "bg-surface text-text-primary shadow-sm" : "text-text-secondary",
                          )}
                        >
                          National ID (NIN)
                        </button>
                      </div>
                    </div>

                    <Field
                      id="kyc-ng-id"
                      label={ngMethod === "bvn" ? "11-digit BVN" : "11-digit NIN"}
                      required
                      hint={
                        ngMethod === "bvn"
                          ? "Dial *565*0# on your registered mobile number to check your BVN."
                          : "Enter the 11-digit National Identification Number on your NIN slip or card."
                      }
                    >
                      {({ id, ...aria }) => (
                        <Input
                          id={id}
                          inputMode="numeric"
                          maxLength={11}
                          placeholder={ngMethod === "bvn" ? "e.g., 22234918239" : "e.g., 12345678901"}
                          value={ngIdNumber}
                          onChange={(e) => setNgIdNumber(e.target.value.replace(/\D/g, ""))}
                          {...aria}
                        />
                      )}
                    </Field>

                    <Button
                      type="submit"
                      size="lg"
                      className="w-full"
                      loading={identitySaving}
                      loadingText="Verifying…"
                    >
                      Verify {ngMethod.toUpperCase()}
                    </Button>
                  </>
                ) : (
                  <div className="space-y-4">
                    <AlertBanner
                      tone="info"
                      title={`Verify ${ngMethod.toUpperCase()}`}
                      description="Enter the verification code issued for your identity check."
                    />
                    <OtpInput
                      value={ngVerifyCode}
                      onChange={setNgVerifyCode}
                      label="Identity verification code"
                      disabled={identitySaving}
                    />
                    <Button
                      type="submit"
                      size="lg"
                      className="w-full"
                      loading={identitySaving}
                      loadingText="Verifying…"
                    >
                      Submit Code
                    </Button>
                  </div>
                )}
              </form>
            ) : null}

            {activeStep === "identity" && !isNigeria ? (
              <form onSubmit={handleInternationalIdentity} noValidate className="space-y-5">
                <div>
                  <h2 className="text-modal-title font-semibold text-text-primary">
                    International Identity Verification ({selectedCountry?.name ?? countryCode})
                  </h2>
                  <p className="mt-1 text-caption text-text-secondary">
                    Upload a clear image of your government-issued ID for verification.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="block text-label text-text-primary">
                    Select Identity Document *
                  </span>
                  <div className="inline-flex rounded-control border border-border bg-background p-1">
                    {(selectedCountry?.methods?.length
                      ? selectedCountry.methods
                      : ["passport", "drivers_license"]
                    ).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setIntlDocType(m === "drivers_license" ? "drivers_license" : "passport")}
                        className={cn(
                          "rounded-control px-3 py-1.5 text-button-sm",
                          intlDocType === m ? "bg-surface text-text-primary shadow-sm" : "text-text-secondary",
                        )}
                      >
                        {m === "drivers_license" ? "Driver's License" : "Passport"}
                      </button>
                    ))}
                  </div>
                </div>

                {requiredJurisdictionFields.map((field) => (
                  <Field
                    key={field.name}
                    id={`intl-${field.name}`}
                    label={field.label ?? field.name}
                    required={field.required}
                  >
                    {({ id }) => (
                      <Input
                        id={id}
                        type={field.type === "date" ? "date" : "text"}
                        value={extraFields[field.name] ?? ""}
                        onChange={(e) =>
                          setExtraFields((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                      />
                    )}
                  </Field>
                ))}

                <div className="space-y-3">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFilePick("front", e.dataTransfer.files?.[0] ?? null);
                    }}
                    className="flex flex-col items-center justify-center rounded-card border-2 border-dashed border-border bg-background p-6 text-center"
                  >
                    <Upload className="mb-2 h-6 w-6 text-text-secondary" aria-hidden="true" />
                    <p className="text-label text-text-primary">
                      {frontFile ? `Front selected: ${frontFile.name}` : "Front of document (required)"}
                    </p>
                    <p className="mt-1 text-caption text-text-secondary">PNG or JPG up to 2MB</p>
                    <input
                      ref={frontInputRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      className="sr-only"
                      aria-label="Upload front of identity document"
                      onChange={(e) => handleFilePick("front", e.target.files?.[0] ?? null)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => frontInputRef.current?.click()}
                    >
                      <FileUp className="h-4 w-4" aria-hidden="true" />
                      {frontFile ? "Replace front file" : "Choose front file"}
                    </Button>
                  </div>

                  {intlDocType === "drivers_license" ? (
                    <div className="flex items-center justify-between rounded-control border border-border bg-background px-4 py-3">
                      <span className="text-caption text-text-secondary">
                        {backFile ? `Back selected: ${backFile.name}` : "Back of driver's license (optional)"}
                      </span>
                      <input
                        ref={backInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        className="sr-only"
                        aria-label="Upload back of driver's license"
                        onChange={(e) => handleFilePick("back", e.target.files?.[0] ?? null)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => backInputRef.current?.click()}
                      >
                        Choose back file
                      </Button>
                    </div>
                  ) : null}

                  {fileError ? (
                    <p role="alert" className="text-label text-status-error">
                      {fileError}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={identitySaving}
                  loadingText="Submitting…"
                >
                  Submit for verification
                </Button>
              </form>
            ) : null}

            {activeStep === "liveness" ? (
              <div className="space-y-5">
                <div>
                  <h2 className="text-modal-title font-semibold text-text-primary">
                    Biometric Liveness Verification
                  </h2>
                  <p className="mt-1 text-caption text-text-secondary">
                    Ensure you are in bright, even lighting and look directly into the camera.
                  </p>
                </div>

                <p className="sr-only" aria-live="polite">
                  {cameraStatusText}
                </p>

                {cameraStage === "instructions" ? (
                  <div className="space-y-4 rounded-card border border-border bg-background p-5">
                    <h3 className="text-card-title font-semibold text-text-primary">Before you start</h3>
                    <ul className="list-disc space-y-1.5 pl-5 text-caption text-text-secondary">
                      <li>Remove hats, sunglasses, or masks that obscure your face.</li>
                      <li>Position your face in front of a well-lit background.</li>
                      <li>Allow camera access when prompted by your browser.</li>
                    </ul>
                    <Button size="lg" className="w-full" onClick={() => void startCamera()}>
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Allow Camera &amp; Start
                    </Button>
                  </div>
                ) : null}

                {cameraStage === "active" ? (
                  <div className="space-y-4">
                    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-card bg-ink">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        aria-label="Live camera preview for selfie verification"
                        className="h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute h-52 w-40 rounded-full border-4 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(10,15,26,0.45)]"
                      />
                    </div>
                    <p className="text-center text-caption text-text-secondary">
                      Position your face inside the oval
                    </p>
                    <Button size="lg" className="w-full" onClick={handleCaptureShot}>
                      Take shot
                    </Button>
                  </div>
                ) : null}

                {cameraStage === "preview" && capturedPreviewUrl ? (
                  <div className="space-y-4">
                    <div className="flex justify-center overflow-hidden rounded-card border border-border bg-background p-4">
                      <Image
                        src={capturedPreviewUrl}
                        alt="Captured selfie preview"
                        width={420}
                        height={315}
                        unoptimized
                        className="max-h-72 w-auto rounded-control object-contain"
                      />
                    </div>
                    <div className="flex gap-3">
                      <Button
                        variant="outline"
                        size="lg"
                        className="flex-1"
                        onClick={() => void startCamera()}
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        Retake
                      </Button>
                      <Button
                        size="lg"
                        className="flex-1"
                        loading={livenessSaving}
                        loadingText="Submitting…"
                        onClick={() => void handleSubmitLiveness()}
                      >
                        Submit Selfie
                      </Button>
                    </div>
                  </div>
                ) : null}

                {(cameraStage === "denied" || cameraStage === "no_camera") ? (
                  <div className="space-y-4 rounded-card border border-red-200 bg-red-50/70 p-5">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="mt-0.5 h-5 w-5 text-status-error" aria-hidden="true" />
                      <div className="space-y-1">
                        <h3 className="text-card-title font-semibold text-text-primary">
                          {cameraStage === "denied" ? "Camera permission denied" : "No camera available"}
                        </h3>
                        <p className="text-caption text-text-secondary">
                          {cameraStage === "denied"
                            ? "Please allow camera access in your browser site settings and try again."
                            : "We could not detect a camera on this device. Connect a webcam or continue from a camera-enabled device."}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => void startCamera()}>
                        Retry Camera
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/dashboard">Continue later</Link>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {(() => {
        const resultIsApproved = isKycApproved(resultModal.status);
        const progressOnboarding = (setupProgressQuery.data?.onboarding ?? {}) as Record<
          string,
          unknown
        >;
        const checklist = (
          typeof progressOnboarding.setupChecklist === "object" &&
          progressOnboarding.setupChecklist !== null
            ? progressOnboarding.setupChecklist
            : null
        ) as Record<string, unknown> | null;
        const progressSummary = (
          typeof progressOnboarding.progress === "object" &&
          progressOnboarding.progress !== null
            ? progressOnboarding.progress
            : null
        ) as Record<string, unknown> | null;
        const setupIsComplete = checklist
          ? Boolean(checklist.completed) ||
            (Boolean(checklist.salaryDateSet) &&
              Boolean(checklist.hasWallet) &&
              Boolean(checklist.hasBeneficiary) &&
              Boolean(checklist.hasSplitRule))
          : Boolean(progressSummary?.setupCompleted);

        if (resultModal.open && resultIsApproved) {
          return (
            <Dialog
              open={resultModal.open}
              onOpenChange={(open) => {
                if (!open) return;
              }}
            >
              <DialogContent
                title="Identity Approved"
                hideHeader
                hideClose
                onEscapeKeyDown={(e) => e.preventDefault()}
                onPointerDownOutside={(e) => e.preventDefault()}
                className="max-w-[436px] overflow-hidden rounded-[20px] p-0 text-center shadow-modal"
              >
                <div className="relative overflow-hidden px-8 pb-9 pt-14">
                  <div
                    aria-hidden="true"
                    className="kyc-sunburst pointer-events-none absolute left-1/2 top-[120px] h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2"
                  />

                  <div className="relative z-10 mx-auto mb-7 flex h-[112px] w-[112px] items-center justify-center rounded-full kyc-check-circle shadow-md">
                    <Check className="h-14 w-14 text-white" strokeWidth={3.5} aria-hidden="true" />
                  </div>

                  <DialogTitle className="relative z-10 text-page-title font-medium tracking-tight text-text-primary">
                    Identity Approved
                  </DialogTitle>
                  <DialogDescription className="relative z-10 mx-auto mt-2.5 max-w-[310px] text-body leading-relaxed text-text-secondary">
                    {resultModal.message}
                  </DialogDescription>
                </div>

                <div className="border-t border-border/80 bg-surface px-6 py-6">
                  <Button
                    size="lg"
                    className="h-12 w-full rounded-[12px] font-medium"
                    onClick={() => {
                      setResultModal((prev) => ({ ...prev, open: false }));
                      router.push(setupIsComplete ? "/dashboard" : "/dashboard?setup=1");
                    }}
                  >
                    {setupIsComplete ? "Continue to Dashboard" : "Continue to Setup Checklist"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          );
        }

        return (
          <Dialog
            open={resultModal.open && !resultIsApproved}
            onOpenChange={(open) => setResultModal((prev) => ({ ...prev, open }))}
          >
            <DialogContent
              title={
                resultModal.status.toLowerCase().includes("pending")
                  ? "Verification Under Review"
                  : `Verification ${normalizeKycStatusLabel(resultModal.status)}`
              }
              description={resultModal.message}
              className="max-w-sm text-center"
            >
              <div className="mb-4 flex justify-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-status-warningBg text-status-warning">
                  <Clock className="h-8 w-8" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <Button
                  className="w-full"
                  onClick={() => {
                    setResultModal((prev) => ({ ...prev, open: false }));
                    router.push("/dashboard");
                  }}
                >
                  Continue to Dashboard
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}
