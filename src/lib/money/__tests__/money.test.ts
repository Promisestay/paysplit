import { describe, expect, it } from "vitest";
import {
  formatGroupedNairaInput,
  formatNgn,
  koboToNairaString,
  parsePositiveTargetKobo,
  percentageOfSalaryKobo,
  toKobo,
} from "@/lib/money/kobo";
import {
  computeTotalPercentageBps,
  simulateSplitExecution,
  sortRulesDeterministically,
  type SplitRuleInput,
} from "@/lib/money/split-engine";
import { isSalaryStillAwaited, resolveExpectedDateForMonth, formatLocalDateTimeLabel } from "@/lib/money/dates";
import {
  AccentColorOptionSchema,
  SetupIncomeResponseSchema,
} from "@/lib/api/schemas/common";
import {
  computeSalaryBaseline,
  resolveNextExpectedSplitDate,
  resolveOnboardingBannerState,
  shouldShowBelowHalfAutoSplitNotice,
} from "@/lib/hooks/use-salary-baseline";
import {
  formatCategory,
  formatDestination,
  formatDestinationTypeBadge,
  formatSource,
  formatSplitRunTrigger,
  formatTransactionDirection,
  formatTransactionType,
  getDestinationHref,
} from "@/lib/api/formatters";
import {
  deriveSplitRunMetrics,
  findSplitRuleForDestination,
  mapSplitRunStatus,
  orderSplitRunTransactions,
  unwrapSplitRun,
  unwrapSplitRunsList,
} from "@/lib/api/split-run-helpers";

describe("kobo money primitives", () => {
  it("converts decimal naira strings without floating point error", () => {
    expect(toKobo("19.99")).toBe(1999);
    expect(toKobo("850,000")).toBe(85000000);
    expect(toKobo("₦12,345.50")).toBe(1234550);
    expect(koboToNairaString(1234550)).toBe("12345.50");
    expect(koboToNairaString(85000000)).toBe("850000");
  });

  it("formats NGN with optional sign", () => {
    expect(formatNgn(85000000)).toBe("₦850,000");
    expect(formatNgn(125050)).toBe("₦1,250.50");
    expect(formatNgn(5000000, { signed: true })).toBe("+₦50,000");
    expect(formatNgn(-5000000, { signed: true })).toBe("-₦50,000");
  });

  it("rounds down in integer kobo on percentage calculations", () => {
    expect(percentageOfSalaryKobo(10001, 10)).toBe(1000);
    expect(percentageOfSalaryKobo(10009, 33.33)).toBe(3335);
    expect(percentageOfSalaryKobo(85000000, 12.5)).toBe(10625000);
    expect(percentageOfSalaryKobo(333, 50)).toBe(166);
  });
});

describe("split allocation engine", () => {
  const baseRules: SplitRuleInput[] = [
    {
      id: "r3",
      name: "Emergency",
      destinationType: "wallet",
      destinationId: "w2",
      destinationName: "Emergency",
      method: "percentage",
      value: 20,
      priority: 2,
      status: "active",
      createdAt: "2026-01-03T10:00:00Z",
    },
    {
      id: "r1",
      name: "Mother",
      destinationType: "beneficiary",
      destinationId: "b1",
      destinationName: "Mother",
      method: "fixed",
      value: 10000000,
      priority: 1,
      status: "active",
      createdAt: "2026-01-02T10:00:00Z",
    },
    {
      id: "r2",
      name: "Rent",
      destinationType: "wallet",
      destinationId: "w1",
      destinationName: "Rent",
      method: "fixed",
      value: 20000000,
      priority: 1,
      status: "active",
      createdAt: "2026-01-01T10:00:00Z",
    },
  ];

  it("sorts by priority ascending then createdAt ascending", () => {
    const sorted = sortRulesDeterministically(baseRules);
    expect(sorted.map((r) => r.id)).toEqual(["r2", "r1", "r3"]);
  });

  it("computes percentages from ORIGINAL confirmed salary, not remainder", () => {
    const res = simulateSplitExecution({
      rules: baseRules,
      originalSalaryKobo: 60000000,
    });
    expect(res.items.map((i) => ({ id: i.ruleId, req: i.requestedKobo, act: i.actualKobo }))).toEqual([
      { id: "r2", req: 20000000, act: 20000000 },
      { id: "r1", req: 10000000, act: 10000000 },
      { id: "r3", req: 12000000, act: 12000000 },
    ]);
    expect(res.totalToWalletsKobo).toBe(32000000);
    expect(res.totalToBeneficiariesKobo).toBe(10000000);
    expect(res.remainderKobo).toBe(18000000);
  });

  it("skips a fixed or percentage rule on insufficient funds and continues later rules", () => {
    const rules: SplitRuleInput[] = [
      { ...baseRules[1]!, id: "big", priority: 1, value: 45000000 },
      { ...baseRules[0]!, id: "pct", priority: 2, method: "percentage", value: 50 },
      { ...baseRules[2]!, id: "small", priority: 3, value: 10000000 },
    ];
    const res = simulateSplitExecution({
      rules,
      originalSalaryKobo: 50000000,
    });
    expect(res.items[0]?.status).toBe("allocated");
    expect(res.items[1]?.status).toBe("skipped_insufficient_funds");
    expect(res.items[1]?.requestedKobo).toBe(25000000);
    expect(res.items[1]?.availableBeforeKobo).toBe(5000000);
    expect(res.items[2]?.status).toBe("skipped_insufficient_funds");

    const partialWithRoom: SplitRuleInput[] = [
      { ...baseRules[1]!, id: "first", priority: 1, value: 40000000 },
      { ...baseRules[2]!, id: "too-big", priority: 2, value: 15000000 },
      { ...baseRules[2]!, id: "fits", priority: 3, value: 8000000 },
    ];
    const res2 = simulateSplitExecution({
      rules: partialWithRoom,
      originalSalaryKobo: 50000000,
    });
    expect(res2.items[0]?.status).toBe("allocated");
    expect(res2.items[1]?.status).toBe("skipped_insufficient_funds");
    expect(res2.items[2]?.status).toBe("allocated");
    expect(res2.remainderKobo).toBe(2000000);
  });

  it("detects over-allocated percentage rules (> 100%)", () => {
    const overRules: SplitRuleInput[] = [
      { ...baseRules[0]!, id: "a", value: 60 },
      { ...baseRules[0]!, id: "b", value: 40.01 },
    ];
    expect(computeTotalPercentageBps(overRules)).toBe(10001);
    const res = simulateSplitExecution({ rules: overRules, originalSalaryKobo: 10000000 });
    expect(res.isOverAllocatedPercentage).toBe(true);
  });
});

describe("expected salary date helpers", () => {
  it("clamps day 31 to last day of short months including leap years", () => {
    expect(resolveExpectedDateForMonth(31, 2026, 1).getUTCDate()).toBe(28);
    expect(resolveExpectedDateForMonth(31, 2024, 1).getUTCDate()).toBe(29);
    expect(resolveExpectedDateForMonth(31, 2026, 3).getUTCDate()).toBe(30);
  });

  it("reports salary still awaited after expected day passes with no credit in month", () => {
    const ref = new Date("2026-03-29T12:00:00Z");
    expect(isSalaryStillAwaited(25, null, ref)).toBe(true);
    expect(isSalaryStillAwaited(25, "2026-02-25T12:00:00Z", ref)).toBe(true);
    expect(isSalaryStillAwaited(25, "2026-03-26T12:00:00Z", ref)).toBe(false);
    expect(isSalaryStillAwaited(31, null, ref)).toBe(false);
  });
});

describe("wallet target formatting and validation", () => {
  it("groups Naira input with commas and parses positive kobo", () => {
    expect(formatGroupedNairaInput("1000000")).toBe("1,000,000");
    expect(formatGroupedNairaInput("1500000.5")).toBe("1,500,000.5");
    expect(parsePositiveTargetKobo("1,000,000")).toEqual({ kobo: 100000000 });
  });

  it("rejects zero or negative target amounts", () => {
    expect(parsePositiveTargetKobo("0")).toEqual({
      error: "Target amount must be greater than zero",
    });
    expect(parsePositiveTargetKobo("-500")).toEqual({
      error: "Target amount must be greater than zero",
    });
  });
});

describe("API boundary schemas and accent colors", () => {
  it("derives unique readable labels from live accent color objects", () => {
    const apiPayload = [
      { key: "green", hex: "#22A447" },
      { key: "orange", hex: "#F5582A" },
      { key: "purple", hex: "#8B3DF5" },
      { key: "blue", hex: "#4BA3F2" },
      { key: "red", hex: "#E5484D" },
      { key: "yellow", hex: "#F5B82A" },
      { key: "teal", hex: "#14B8A6" },
      { key: "pink", hex: "#EC4899" },
    ];
    const parsed = apiPayload.map((item) => AccentColorOptionSchema.parse(item));
    const labels = parsed.map((c) => c.label);
    expect(labels).toEqual(["Green", "Orange", "Purple", "Blue", "Red", "Yellow", "Teal", "Pink"]);
    expect(new Set(labels).size).toBe(apiPayload.length);
  });

  it("unwraps { income } once and keeps null as null", () => {
    expect(SetupIncomeResponseSchema.parse({ income: null })).toBeNull();
    expect(
      SetupIncomeResponseSchema.parse({
        income: { employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 },
      }),
    ).toMatchObject({ employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 });
  });
});

describe("shared salary baseline and onboarding selectors", () => {
  it("returns null baseline when neither confirmed salary nor expected income exists", () => {
    const state = computeSalaryBaseline({
      income: null,
      summary: {
        income: null,
        salaryAccount: { balance: 0 },
        splitAllocation: { amount: 0, percentOfSalary: 0 },
        partition: { baselineSalary: null, remaining: 0 },
      },
      salaryAccount: { status: "not_issued", balance: 0 },
      runs: [],
    });
    expect(state.baselineKobo).toBeNull();
    expect(state.source).toBe("none");
    expect(state.confirmedAllocatedThisCycleKobo).toBe(0);
    expect(state.nextExpectedDate).toBeNull();
  });

  it("distinguishes expected salary from confirmed salary and shares next split date", () => {
    const refDate = new Date("2026-12-06T08:00:00Z");
    const expectedState = computeSalaryBaseline({
      income: { employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 },
      summary: {
        salaryAccount: { balance: 0 },
        splitAllocation: { amount: 0 },
        partition: { baselineSalary: 20000000, remaining: 20000000 },
      },
      runs: [],
      referenceDate: refDate,
    });
    expect(expectedState.baselineKobo).toBe(20000000);
    expect(expectedState.source).toBe("expected");
    expect(expectedState.confirmedSalaryKobo).toBeNull();
    expect(expectedState.confirmedAllocatedThisCycleKobo).toBe(0);

    const sharedDate = resolveNextExpectedSplitDate({
      income: { monthlyAmount: 20000000, paydayDay: 25 },
      referenceDate: refDate,
    });
    expect(expectedState.nextExpectedDate?.toISOString()).toBe(
      sharedDate.nextExpectedDate?.toISOString(),
    );
  });

  it("maps every KYC and setupChecklist onboarding state correctly", () => {
    expect(
      resolveOnboardingBannerState({ kycStatus: "not_started" }),
    ).toMatchObject({ showBanner: true, ctaLabel: "Start KYC", ctaHref: "/onboarding/kyc" });

    expect(
      resolveOnboardingBannerState({ kycStatus: "in_progress" }),
    ).toMatchObject({ showBanner: true, ctaLabel: "Resume KYC" });

    expect(
      resolveOnboardingBannerState({ kycStatus: "pending_review" }),
    ).toMatchObject({ showBanner: true, ctaLabel: "View KYC Status" });

    expect(
      resolveOnboardingBannerState({ kycStatus: "action_required" }),
    ).toMatchObject({ showBanner: true, ctaLabel: "Update KYC" });

    expect(
      resolveOnboardingBannerState({ kycStatus: "rejected" }),
    ).toMatchObject({ showBanner: true, ctaLabel: "Resubmit KYC" });

    const incompleteApproved = resolveOnboardingBannerState({
      kycStatus: "approved",
      progressData: {
        onboarding: {
          kycStatus: "approved",
          setupChecklist: {
            salaryDateSet: true,
            hasWallet: false,
            hasBeneficiary: false,
            hasSplitRule: false,
            completed: false,
          },
        },
      },
    });
    expect(incompleteApproved).toMatchObject({
      showBanner: true,
      showKycStatusBadge: false,
      title: "Finish setting up your salary splits (1 of 4 steps done)",
      ctaLabel: "Continue setup",
      opensSetupModal: true,
      firstUnfinishedStep: "wallet",
    });

    const completeApproved = resolveOnboardingBannerState({
      kycStatus: "approved",
      progressData: {
        onboarding: {
          kycStatus: "approved",
          setupChecklist: {
            salaryDateSet: true,
            hasWallet: true,
            hasBeneficiary: true,
            hasSplitRule: true,
            completed: true,
          },
        },
      },
    });
    expect(completeApproved.showBanner).toBe(false);
  });

  it("formats entity destinations, links, enums, and under-half auto-split notice safely", () => {
    expect(
      formatDestination({ type: "salary_account", id: null, name: "Salary Account" }),
    ).toBe("Salary Account");
    expect(
      getDestinationHref({ type: "salary_account", id: null, name: "Salary Account" }),
    ).toBeNull();
    expect(
      getDestinationHref({ type: "wallet", id: "wal-123", name: "Emergency" }),
    ).toBe("/destinations/wallets/wal-123");
    expect(
      getDestinationHref({ type: "beneficiary", id: "ben-456", name: "Landlord" }),
    ).toBe("/destinations/beneficiaries/ben-456");
    expect(formatDestination(null, "Fallback Dest")).toBe("Fallback Dest");
    expect(formatSource(null, "Transfer from Talent Nation Payroll")).toBe(
      "Transfer from Talent Nation Payroll",
    );
    expect(formatCategory(null)).toBe("General");
    expect(formatTransactionType("salary_credit")).toBe("Salary Credit");
    expect(formatTransactionType("mystery_adjustment")).toBe("Mystery Adjustment");
    expect(formatTransactionDirection("in")).toBe("Money In");
    expect(formatTransactionDirection("sideways")).toBe("Sideways");

    expect(
      shouldShowBelowHalfAutoSplitNotice({
        salaryBalanceKobo: 10000000,
        expectedSalaryKobo: 25000000,
        confirmedAllocatedThisCycleKobo: 0,
        notifications: [
          {
            id: "n1",
            type: "salary_received",
            data: { autoSplit: false, transactionId: "tx-1" },
          },
        ],
      }),
    ).toBe(true);
  });
});

describe("split run schemas, status mapping, and breakdown consistency", () => {
  it("parses real GET /split-runs/{id} payload, orders by createdAt, and derives card totals without coercing missing fields", () => {
    const fixture = {
      id: "run-fixture-001",
      trigger: "manual",
      status: "completed",
      baseAmount: 19995000,
      availableAmount: 19995000,
      toWallets: 10000000,
      toBeneficiaries: 5000000,
      fees: 5000,
      skipped: [],
      creditTransactionId: null,
      createdAt: "2026-12-06T10:32:53.690Z",
      completedAt: "2026-12-06T10:32:56.994Z",
      transactions: [
        {
          id: "tx-wallet-001",
          reference: "PAY-20261206-WAL1",
          type: "wallet_allocation",
          status: "success",
          title: "School fees Wallet",
          direction: "out",
          amount: 10000000,
          signedAmount: -10000000,
          fee: 0,
          currency: "NGN",
          category: { id: "cat-edu", name: "Education", slug: "education" },
          destination: { type: "wallet", id: "wal-edu-001", name: "School fees" },
          narration: "school fees",
          createdAt: "2026-12-06T10:32:54.764Z",
          completedAt: "2026-12-06T10:32:54.764Z",
        },
        {
          id: "tx-ben-001",
          reference: "PAY-20261206-BEN1",
          type: "beneficiary_payout",
          status: "success",
          title: "Transfer to Ada Obi",
          direction: "out",
          amount: 5000000,
          signedAmount: -5000000,
          fee: 5000,
          currency: "NGN",
          category: { id: "cat-edu", name: "Education", slug: "education" },
          destination: { type: "beneficiary", id: "ben-edu-001", name: "Ada Obi" },
          narration: "payment for school fees",
          createdAt: "2026-12-06T10:32:54.277Z",
          completedAt: "2026-12-06T10:32:56.605Z",
        },
      ],
    };

    const parsed = unwrapSplitRun(fixture);
    const metrics = deriveSplitRunMetrics(parsed);
    expect(metrics.salaryUsedKobo).toBe(15000000);
    expect(metrics.toWalletsKobo! + metrics.toBeneficiariesKobo!).toBe(metrics.salaryUsedKobo);
    expect(metrics.remainingKobo).toBe(19995000 - 10000000 - 5000000 - 5000);

    const ordered = orderSplitRunTransactions(parsed.transactions);
    expect(ordered.map((t) => t.id)).toEqual(["tx-ben-001", "tx-wallet-001"]);
    const walletSum = ordered
      .filter((t) => t.destination && typeof t.destination === "object" && t.destination.type === "wallet")
      .reduce((acc, t) => acc + (t.amount ?? 0), 0);
    const benSum = ordered
      .filter((t) => t.destination && typeof t.destination === "object" && t.destination.type === "beneficiary")
      .reduce((acc, t) => acc + (t.amount ?? 0), 0);
    const feeSum = ordered.reduce((acc, t) => acc + (t.fee ?? 0), 0);
    expect(walletSum).toBe(metrics.toWalletsKobo);
    expect(benSum).toBe(metrics.toBeneficiariesKobo);
    expect(feeSum).toBe(metrics.feesKobo);

    const missingRun = unwrapSplitRun({ id: "run-partial-missing", trigger: "automatic", status: "partial" });
    const missingMetrics = deriveSplitRunMetrics(missingRun);
    expect(missingMetrics.salaryUsedKobo).toBeNull();
    expect(missingMetrics.remainingKobo).toBeNull();
    expect(missingMetrics.feesKobo).toBeNull();

    const list = unwrapSplitRunsList({ data: [fixture], pagination: { total: 1, page: 1, limit: 10 } });
    expect(list.items).toHaveLength(1);
    expect(list.items[0]?.id).toBe("run-fixture-001");
  });

  it("maps split run triggers, statuses, date labels, badges, and rule destination lookups totally", () => {
    expect(formatSplitRunTrigger("manual")).toBe("Manual run");
    expect(formatSplitRunTrigger("automatic")).toBe("Automatic run");
    expect(formatSplitRunTrigger("salary_credit")).toBe("Automatic run");
    expect(formatSplitRunTrigger("custom_cron")).toBe("Custom Cron");

    expect(mapSplitRunStatus("completed")).toEqual({ status: "success", label: "Successful" });
    expect(mapSplitRunStatus("partial")).toEqual({
      status: "partially_completed",
      label: "Partially Completed",
    });
    expect(mapSplitRunStatus("failed")).toEqual({ status: "failed", label: "Failed" });
    expect(mapSplitRunStatus("pending")).toEqual({ status: "pending", label: "Pending" });
    expect(mapSplitRunStatus("processing")).toEqual({ status: "pending", label: "Pending" });
    expect(mapSplitRunStatus("mystery_state")).toEqual({ status: "unknown", label: "Mystery State" });

    expect(formatDestinationTypeBadge({ type: "wallet", id: "wal-1", name: "School fees" })).toBe("Wallet");
    expect(formatDestinationTypeBadge({ type: "beneficiary", id: "ben-1", name: "Ada Obi" })).toBe("Beneficiary");
    expect(formatLocalDateTimeLabel("2026-12-06T10:32:53.690Z")).toMatch(/^\d{1,2} Dec 2026, \d{2}:\d{2}$/);

    const matched = findSplitRuleForDestination(
      { type: "wallet", id: "wal-edu-001", name: "School fees" },
      [
        {
          id: "rule-1",
          name: "Tuition Reserve",
          priority: 1,
          destinationType: "wallet",
          walletId: "wal-edu-001",
          method: "fixed",
          value: 10000000,
          status: "active",
        },
      ],
    );
    expect(matched?.name).toBe("Tuition Reserve");
    expect(matched?.priority).toBe(1);
    expect(
      findSplitRuleForDestination({ type: "beneficiary", id: "ben-deleted", name: "Ada Obi" }, []),
    ).toBeNull();
  });
});
