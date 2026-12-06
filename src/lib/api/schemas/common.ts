import { z } from "zod";

export function parseLenient<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown,
  context: string,
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[PaySplit schema mismatch: ${context}]`, result.error.issues);
    }
    return data as z.infer<T>;
  }
  return result.data;
}

export const CountrySchema = z
  .object({
    code: z.string(),
    name: z.string(),
    dialCode: z.string(),
    currency: z.string(),
    region: z.string(),
    methods: z.array(z.string()).default([]),
  })
  .passthrough();

export const CategorySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    slug: z.string().optional(),
  })
  .passthrough();

export const BankSchema = z
  .object({
    code: z.string(),
    name: z.string(),
  })
  .passthrough();

export function formatAccentColorLabel(key: string): string {
  const normalized = key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!normalized) return key;
  return normalized.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const AccentColorOptionSchema = z
  .object({
    key: z.string(),
    hex: z.string().nullable().optional(),
    label: z.string().optional(),
    name: z.string().optional(),
  })
  .passthrough()
  .transform((item) => ({
    key: item.key,
    hex: item.hex ?? null,
    label: (item.label ?? item.name)?.trim() || formatAccentColorLabel(item.key),
  }));

export const IncomeSchema = z
  .object({
    employerName: z.string().nullable().optional(),
    monthlyAmount: z.number().nullable().optional(),
    currency: z.string().optional(),
    paydayDay: z.number().nullable().optional(),
    paydayLabel: z.string().nullable().optional(),
    nextPayday: z.string().nullable().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export const SetupIncomeResponseSchema = z
  .object({
    income: IncomeSchema.nullable(),
  })
  .passthrough()
  .transform((res) => res.income);

export const SetupChecklistSchema = z
  .object({
    salaryDateSet: z.boolean().default(false),
    hasWallet: z.boolean().default(false),
    hasBeneficiary: z.boolean().default(false),
    hasSplitRule: z.boolean().default(false),
    completed: z.boolean().default(false),
  })
  .passthrough();

export const UserSchema = z
  .object({
    id: z.string().optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    email: z.string().optional(),
    phoneNumber: z.string().nullable().optional(),
    country: z.string().nullable().optional(),
    countryCode: z.string().nullable().optional(),
    tier: z.union([z.string(), z.number()]).nullable().optional(),
    role: z.string().optional(),
    kycStatus: z.string().optional(),
    profileImageUrl: z.string().nullable().optional(),
    createdAt: z.string().optional(),
  })
  .passthrough();

export const OnboardingSchema = z
  .object({
    kycCompleted: z.boolean().optional(),
    kycStatus: z.string().optional(),
    setupPercent: z.number().optional(),
    percent: z.number().optional(),
    setupChecklist: SetupChecklistSchema.optional(),
    progress: z
      .object({
        signupCompleted: z.boolean().optional(),
        kycCompleted: z.boolean().optional(),
        setupCompleted: z.boolean().optional(),
        percent: z.number().optional(),
      })
      .passthrough()
      .optional(),
    nextStep: z.string().optional(),
  })
  .passthrough();

export const SetupProgressResponseSchema = z
  .object({
    onboarding: OnboardingSchema.optional(),
  })
  .passthrough();

export const AuthSessionResponseSchema = z
  .object({
    user: UserSchema.nullable().optional(),
    onboarding: OnboardingSchema.nullable().optional(),
    authenticated: z.boolean().optional(),
  })
  .passthrough();

export const SalaryAccountSchema = z
  .object({
    status: z.string().default("not_issued"),
    accountNumber: z.string().nullable().optional(),
    accountName: z.string().nullable().optional(),
    bankName: z.string().nullable().optional(),
    balance: z.number().optional(),
    availableBalance: z.number().optional(),
    actionRequired: z.string().nullable().optional(),
    failureReason: z.string().nullable().optional(),
  })
  .passthrough();

export const WalletSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    categoryId: z.string().optional(),
    category: z.union([z.string(), CategorySchema]).optional(),
    categoryName: z.string().optional(),
    accentColor: z.string().optional(),
    balance: z.number().default(0),
    availableBalance: z.number().optional(),
    targetAmount: z.number().nullable().optional(),
    totalAllocated: z.number().optional(),
    totalMovedBack: z.number().optional(),
    pendingAmount: z.number().optional(),
    goalProgressPercent: z.number().nullable().optional(),
    createdAt: z.string().optional(),
    linkedRule: z.unknown().nullable().optional(),
  })
  .passthrough();

export const BeneficiarySchema = z
  .object({
    id: z.string(),
    accountName: z.string().optional(),
    name: z.string().optional(),
    bankCode: z.string().optional(),
    bankName: z.string().optional(),
    accountNumber: z.string().optional(),
    maskedAccountNumber: z.string().optional(),
    categoryId: z.string().optional(),
    category: z.union([z.string(), CategorySchema]).optional(),
    categoryName: z.string().optional(),
    narration: z.string().nullable().optional(),
    status: z.string().default("active"),
    totalAllocated: z.number().optional(),
    nextSplitDate: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    linkedRule: z.unknown().nullable().optional(),
  })
  .passthrough();

export const SplitRuleSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    priority: z.number(),
    destinationType: z.enum(["wallet", "beneficiary"]),
    walletId: z.string().nullable().optional(),
    beneficiaryId: z.string().nullable().optional(),
    destinationId: z.string().optional(),
    destinationName: z.string().optional(),
    destination: z.unknown().optional(),
    method: z.enum(["fixed", "percentage"]),
    value: z.number(),
    status: z.enum(["active", "paused"]).default("active"),
    allocatedThisMonth: z.number().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export const PaginationSchema = z
  .object({
    total: z.number(),
    page: z.number(),
    limit: z.number(),
    pages: z.number().optional(),
    totalPages: z.number().optional(),
  })
  .passthrough();

export const TransactionDestinationObjectSchema = z.object({
  type: z.string().nullable().optional(),
  id: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  accountName: z.string().nullable().optional(),
  bankName: z.string().nullable().optional(),
});

export const TransactionDestinationSchema = z.union([
  z.string(),
  TransactionDestinationObjectSchema,
]);

export const TransactionSchema = z
  .object({
    id: z.string(),
    reference: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    direction: z.string().nullable().optional(),
    category: z.union([z.string(), CategorySchema]).nullable().optional(),
    categoryName: z.string().nullable().optional(),
    destination: TransactionDestinationSchema.nullable().optional(),
    destinationName: z.string().nullable().optional(),
    destinationType: z.string().nullable().optional(),
    source: TransactionDestinationSchema.nullable().optional(),
    description: z.string().nullable().optional(),
    narration: z.string().nullable().optional(),
    amount: z.number().nullable().optional(),
    signedAmount: z.number().nullable().optional(),
    fee: z.number().nullable().optional(),
    currency: z.string().nullable().optional(),
    status: z.string().default("pending"),
    providerReference: z.string().nullable().optional(),
    failureReason: z.string().nullable().optional(),
    splitRuleId: z.string().nullable().optional(),
    splitRunId: z.string().nullable().optional(),
    createdAt: z.string().nullable().optional(),
    completedAt: z.string().nullable().optional(),
  })
  .passthrough();

export const TransactionsListResponseSchema = z
  .object({
    data: z.array(TransactionSchema).optional(),
    items: z.array(TransactionSchema).optional(),
    transactions: z.array(TransactionSchema).optional(),
    pagination: PaginationSchema.optional(),
    meta: PaginationSchema.optional(),
  })
  .passthrough();

export const SplitRunSkippedItemSchema = z
  .object({
    id: z.string().nullable().optional(),
    ruleId: z.string().nullable().optional(),
    splitRuleId: z.string().nullable().optional(),
    ruleName: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
    priority: z.number().nullable().optional(),
    destination: TransactionDestinationSchema.nullable().optional(),
    destinationName: z.string().nullable().optional(),
    destinationType: z.string().nullable().optional(),
    requestedAmount: z.number().nullable().optional(),
    amount: z.number().nullable().optional(),
    availableAmount: z.number().nullable().optional(),
    reason: z.string().nullable().optional(),
    skipReason: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const SplitRunSchema = z
  .object({
    id: z.string(),
    trigger: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    baseAmount: z.number().nullable().optional(),
    availableAmount: z.number().nullable().optional(),
    toWallets: z.number().nullable().optional(),
    toBeneficiaries: z.number().nullable().optional(),
    fees: z.number().nullable().optional(),
    skipped: z.array(SplitRunSkippedItemSchema).nullable().optional(),
    creditTransactionId: z.string().nullable().optional(),
    createdAt: z.string().nullable().optional(),
    completedAt: z.string().nullable().optional(),
    transactions: z.array(TransactionSchema).nullable().optional(),
  })
  .passthrough();

export const SplitRunsListResponseSchema = z
  .object({
    data: z.array(SplitRunSchema).optional(),
    items: z.array(SplitRunSchema).optional(),
    runs: z.array(SplitRunSchema).optional(),
    pagination: PaginationSchema.optional(),
    meta: PaginationSchema.optional(),
  })
  .passthrough();

export const NotificationDataPayloadSchema = z
  .object({
    autoSplit: z.boolean().nullable().optional(),
    transactionId: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    nextStep: z.string().nullable().optional(),
    splitRunId: z.string().nullable().optional(),
  })
  .passthrough();

export const NotificationSchema = z
  .object({
    id: z.string(),
    title: z.string().nullable().optional(),
    message: z.string().nullable().optional(),
    body: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    data: NotificationDataPayloadSchema.nullable().optional(),
    read: z.boolean().optional(),
    isRead: z.boolean().optional(),
    readAt: z.string().nullable().optional(),
    createdAt: z.string().nullable().optional(),
  })
  .passthrough();

export const NotificationsListResponseSchema = z
  .object({
    data: z.array(NotificationSchema).optional(),
    items: z.array(NotificationSchema).optional(),
    notifications: z.array(NotificationSchema).optional(),
    pagination: PaginationSchema.optional(),
    meta: PaginationSchema.optional(),
    unreadCount: z.number().optional(),
  })
  .passthrough();

export const DashboardSummarySchema = z
  .object({
    firstName: z.string().nullable().optional(),
    tier: z.union([z.number(), z.string()]).nullable().optional(),
    kycStatus: z.string().nullable().optional(),
    salaryAccount: SalaryAccountSchema.nullable().optional(),
    income: IncomeSchema.nullable().optional(),
    splitAllocation: z
      .union([
        z.number(),
        z
          .object({
            amount: z.number().nullable().optional(),
            activeRules: z.number().nullable().optional(),
            percentOfSalary: z.number().nullable().optional(),
          })
          .passthrough(),
      ])
      .nullable()
      .optional(),
    wallets: z
      .object({
        total: z.number().nullable().optional(),
        activeCount: z.number().nullable().optional(),
        withTargetCount: z.number().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    nextSplitRun: z
      .object({
        date: z.string().nullable().optional(),
        fundStatus: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    partition: z
      .object({
        baselineSalary: z.number().nullable().optional(),
        toWallets: z.number().nullable().optional(),
        wallets: z.number().nullable().optional(),
        toBeneficiaries: z.number().nullable().optional(),
        beneficiaries: z.number().nullable().optional(),
        remaining: z.number().nullable().optional(),
        remainingPercent: z.number().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    unreadNotifications: z.number().nullable().optional(),
    onboarding: OnboardingSchema.nullable().optional(),
    salaryAccountBalance: z.number().nullable().optional(),
    balance: z.number().nullable().optional(),
    salaryReceived: z.number().nullable().optional(),
    periodSalaryReceived: z.number().nullable().optional(),
    confirmedSalary: z.number().nullable().optional(),
    totalAllocated: z.number().nullable().optional(),
    totalInWallets: z.number().nullable().optional(),
    totalWalletBalance: z.number().nullable().optional(),
    salaryRemaining: z.number().nullable().optional(),
    lastSalaryReceivedAt: z.string().nullable().optional(),
    paydayDay: z.number().nullable().optional(),
  })
  .passthrough();

export const DashboardCashFlowBucketSchema = z
  .object({
    period: z.string().nullable().optional(),
    label: z.string().nullable().optional(),
    month: z.string().nullable().optional(),
    date: z.string().nullable().optional(),
    inflow: z.number().nullable().optional(),
    toWallets: z.number().nullable().optional(),
    wallets: z.number().nullable().optional(),
    walletsAmount: z.number().nullable().optional(),
    wallet: z.number().nullable().optional(),
    toBeneficiaries: z.number().nullable().optional(),
    beneficiaries: z.number().nullable().optional(),
    beneficiariesAmount: z.number().nullable().optional(),
    beneficiary: z.number().nullable().optional(),
    movedBack: z.number().nullable().optional(),
  })
  .passthrough();

export const DashboardCashFlowResponseSchema = z.union([
  z.array(DashboardCashFlowBucketSchema),
  z
    .object({
      from: z.string().nullable().optional(),
      to: z.string().nullable().optional(),
      granularity: z.string().nullable().optional(),
      buckets: z.array(DashboardCashFlowBucketSchema).optional(),
      series: z.array(DashboardCashFlowBucketSchema).optional(),
      data: z.array(DashboardCashFlowBucketSchema).optional(),
    })
    .passthrough(),
]);
