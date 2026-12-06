export function maskIdentifier(value: string | null | undefined, visibleTrailing = 4): string {
  if (!value) return "••••••••";
  const trimmed = value.trim();
  if (trimmed.length <= visibleTrailing) return "•".repeat(trimmed.length);
  const maskedLen = Math.max(4, trimmed.length - visibleTrailing);
  return `${"*".repeat(maskedLen)}${trimmed.slice(-visibleTrailing)}`;
}

const COUNTRY_PHONE_PATTERNS: Record<string, { regex: RegExp; hint: string }> = {
  NG: { regex: /^(0[789][01]\d{8}|[789][01]\d{8})$/, hint: "Enter a 10 or 11-digit Nigerian mobile number (e.g. 8031234567 or 08031234567)" },
  GH: { regex: /^0?\d{9}$/, hint: "Enter a valid 9 to 10-digit Ghanaian mobile number" },
  KE: { regex: /^0?[17]\d{8}$/, hint: "Enter a valid Kenyan mobile number" },
  ZA: { regex: /^0?\d{9}$/, hint: "Enter a valid South African mobile number" },
  GB: { regex: /^0?7\d{9}$/, hint: "Enter a valid UK mobile number" },
  US: { regex: /^\d{10}$/, hint: "Enter a 10-digit US phone number" },
};

export function validatePhoneForCountry(
  localNumber: string,
  countryCode: string,
): { valid: boolean; message?: string } {
  const digits = localNumber.replace(/[\s()-]/g, "");
  if (!digits) {
    return { valid: false, message: "Phone number is required" };
  }
  const rule = COUNTRY_PHONE_PATTERNS[countryCode.toUpperCase()];
  if (!rule) {
    return /^\d{7,15}$/.test(digits)
      ? { valid: true }
      : { valid: false, message: "Enter a valid phone number (7 to 15 digits)" };
  }
  return rule.regex.test(digits) ? { valid: true } : { valid: false, message: rule.hint };
}

export function formatE164Phone(localNumber: string, dialCode: string): string {
  const digits = localNumber.replace(/[\s()-]/g, "");
  if (digits.startsWith("+")) return digits;
  const normalizedLocal = digits.startsWith("0") ? digits.slice(1) : digits;
  return `${dialCode}${normalizedLocal}`;
}

export function isKycApproved(status: string | null | undefined): boolean {
  if (!status) return false;
  const s = status.toLowerCase().trim();
  return s === "approved" || s === "verified";
}

export function normalizeKycStatusLabel(status: string | null | undefined): string {
  if (!status) return "Not started";
  const key = status.toLowerCase().trim().replace(/[\s-]+/g, "_");
  const map: Record<string, string> = {
    not_started: "Not started",
    in_progress: "In progress",
    pending_review: "Pending review",
    pending: "Pending review",
    action_required: "Action required",
    approved: "Approved",
    verified: "Approved",
    rejected: "Rejected",
    reverification_required: "Re-verification required",
    re_verification_required: "Re-verification required",
  };
  return map[key] ?? status;
}
