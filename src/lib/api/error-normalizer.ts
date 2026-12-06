import type { NormalizedErrorInfo } from "@/components/ui/error-state";

export class ApiError extends Error {
  statusCode: number;
  code?: string;
  rawMessage: string | string[];
  details?: unknown;

  constructor({
    statusCode,
    code,
    message,
    details,
  }: {
    statusCode: number;
    code?: string;
    message: string | string[];
    details?: unknown;
  }) {
    const display = Array.isArray(message) ? message.join(". ") : message;
    super(display);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.rawMessage = message;
    this.details = details;
  }
}

const CODE_COPY: Record<string, { title: string; message: string; nextAction?: string }> = {
  ACCOUNT_SETUP_INCOMPLETE: {
    title: "Finish setting up your account",
    message: "Your email verification or password setup is not complete yet. We sent a fresh verification code to your email.",
    nextAction: "Enter the 6-digit code to finish creating your password.",
  },
  INVALID_CURRENT_PASSWORD: {
    title: "Current password is incorrect",
    message: "The current password you entered did not match.",
    nextAction: "Check your current password and try again.",
  },
  PASSWORD_UNCHANGED: {
    title: "Choose a different password",
    message: "Your new password cannot be the same as your current password.",
  },
  IDENTITY_NOT_FOUND: {
    title: "Identity record not found",
    message: "We could not match that identifier with the verification provider.",
    nextAction: "Verify the 11-digit number and try again.",
  },
  NAME_MISMATCH: {
    title: "Name does not match identity record",
    message: "The name on your PaySplit profile does not match the name on your government ID.",
    nextAction: "Update your profile name before KYC approval or check the ID you entered.",
  },
  DOB_MISMATCH: {
    title: "Date of birth mismatch",
    message: "Your date of birth did not match the verification record.",
    nextAction: "Confirm your details or contact support if this looks wrong.",
  },
  ATTEMPTS_EXCEEDED: {
    title: "Verification attempts reached",
    message: "You have reached the maximum verification attempts allowed for now.",
    nextAction: "Please wait before trying again or contact support.",
  },
  PROVIDER_UNAVAILABLE: {
    title: "Verification provider unavailable",
    message: "Our verification partner is temporarily unavailable.",
    nextAction: "Wait a short while and try again when the service recovers.",
  },
  BANK_LOOKUP_UNAVAILABLE: {
    title: "Bank lookup unavailable",
    message: "We could not reach the bank name lookup service right now.",
    nextAction: "Please wait a moment and try resolving the account again.",
  },
  ACCOUNT_NOT_FOUND: {
    title: "Account number not found",
    message: "We could not find an account matching that bank and 10-digit number.",
    nextAction: "Double-check the bank and account number.",
  },
  UNKNOWN_BANK: {
    title: "Unsupported bank selected",
    message: "The selected bank code is not recognized by the payout provider.",
  },
  BENEFICIARY_EXISTS: {
    title: "Beneficiary already saved",
    message: "This bank account is already saved in your Beneficiaries list.",
  },
  WALLET_NAME_TAKEN: {
    title: "Wallet name already exists",
    message: "You already have a Wallet with that name.",
    nextAction: "Choose a distinct Wallet name.",
  },
  WALLET_NOT_EMPTY: {
    title: "Wallet cannot be deleted",
    message: "Wallets with a non-zero balance or pending transactions cannot be deleted.",
    nextAction: "Move available funds back to your salary account first.",
  },
  INSUFFICIENT_BALANCE: {
    title: "Insufficient Wallet balance",
    message: "The requested amount exceeds the available balance in this Wallet.",
  },
  DESTINATION_HAS_RULE: {
    title: "Destination already has a rule",
    message: "Each Wallet or Beneficiary can only have one split rule.",
    nextAction: "Reconfigure the existing rule instead of creating a new one.",
  },
  ALLOCATION_EXCEEDS_SALARY: {
    title: "Total percentage exceeds 100%",
    message: "Your active percentage rules cannot allocate more than 100% of your salary.",
  },
  SALARY_ACCOUNT_NOT_ACTIVE: {
    title: "Salary account not active",
    message: "Your dedicated virtual salary account must be active before running a split.",
    nextAction: "Check your KYC and salary account provisioning status.",
  },
  NO_ACTIVE_RULES: {
    title: "No active split rules",
    message: "You need at least one active split rule to run a split.",
    nextAction: "Activate or create a split rule first.",
  },
  NOTHING_TO_SPLIT: {
    title: "No unallocated funds available",
    message: "There are currently no eligible unallocated funds in your salary account.",
  },
  KYC_REQUIRED: {
    title: "KYC verification required",
    message: "This financial action is locked until your identity verification is approved.",
    nextAction: "Complete your KYC verification to unlock this action.",
  },
  NAME_LOCKED: {
    title: "Legal name is locked",
    message: "Your first and last name cannot be edited after KYC approval.",
  },
  REQUEST_TIMEOUT: {
    title: "Request timed out",
    message: "The server took longer than 30 seconds to respond.",
    nextAction: "Check your internet connection and click Try again.",
  },
};

function mapFieldErrors(messages: string[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const msg of messages) {
    const lower = msg.toLowerCase();
    if (lower.includes("email")) fields.email = msg;
    else if (lower.includes("confirmpassword") || lower.includes("match")) fields.confirmPassword = msg;
    else if (lower.includes("currentpassword")) fields.currentPassword = msg;
    else if (lower.includes("newpassword")) fields.newPassword = msg;
    else if (lower.includes("password")) fields.password = msg;
    else if (lower.includes("firstname")) fields.firstName = msg;
    else if (lower.includes("lastname")) fields.lastName = msg;
    else if (lower.includes("phone")) fields.phoneNumber = msg;
    else if (lower.includes("accountnumber")) fields.accountNumber = msg;
    else if (lower.includes("bankcode")) fields.bankCode = msg;
    else if (lower.includes("payday")) fields.paydayDay = msg;
    else if (lower.includes("monthlyamount")) fields.monthlyAmount = msg;
    else if (lower.includes("targetamount")) fields.targetAmount = msg;
    else if (lower.includes("name")) fields.name = msg;
    else if (lower.includes("value")) fields.value = msg;
    else if (lower.includes("priority")) fields.priority = msg;
  }
  return fields;
}

export function normalizeError(err: unknown): NormalizedErrorInfo {
  if (err instanceof ApiError) {
    if (err.code && CODE_COPY[err.code]) {
      const mapped = CODE_COPY[err.code]!;
      return {
        kind: err.statusCode >= 500 ? "provider" : "client",
        statusCode: err.statusCode,
        code: err.code,
        title: mapped.title,
        message: mapped.message,
        nextAction: mapped.nextAction,
      };
    }

    const msgList = Array.isArray(err.rawMessage) ? err.rawMessage : [err.rawMessage];
    const joined = msgList.filter(Boolean).join(". ") || "Request could not be completed.";
    const fieldErrors = Array.isArray(err.rawMessage) ? mapFieldErrors(err.rawMessage) : undefined;

    if (err.statusCode === 429) {
      return {
        kind: "client",
        statusCode: 429,
        code: err.code,
        title: "Too many requests",
        message: joined,
        nextAction: "Please wait a moment before trying again.",
      };
    }

    if (err.statusCode === 503) {
      return {
        kind: "provider",
        statusCode: 503,
        code: err.code,
        title: "Service temporarily unavailable",
        message: joined,
        nextAction: "An upstream provider is currently unavailable. Please try again later.",
      };
    }

    if (err.statusCode >= 500) {
      return {
        kind: "server",
        statusCode: err.statusCode,
        code: err.code,
        title: "Server error",
        message: "Something went wrong on our side while processing your request.",
        nextAction: "You can try again shortly.",
      };
    }

    return {
      kind: "client",
      statusCode: err.statusCode,
      code: err.code,
      title: err.statusCode === 403 ? "Action restricted" : "Unable to complete request",
      message: joined,
      fieldErrors: fieldErrors && Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    };
  }

  if (err instanceof TypeError || (err instanceof Error && /network|fetch|abort/i.test(err.message))) {
    return {
      kind: "network",
      title: "Connection issue",
      message: "We could not reach PaySplit. Check your internet connection and try again.",
    };
  }

  return {
    kind: "server",
    title: "Unexpected error",
    message: err instanceof Error ? err.message : "An unexpected error occurred.",
  };
}
