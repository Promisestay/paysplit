import * as React from "react";
import { describe, expect, it, beforeAll, afterAll, afterEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { apiRequest } from "@/lib/api/client";
import { normalizeError } from "@/lib/api/error-normalizer";
import DashboardPage from "@/app/(app)/dashboard/page";
import DestinationsPage from "@/app/(app)/destinations/page";
import SplitRulesPage from "@/app/(app)/split-rules/page";
import TransactionsPage from "@/app/(app)/transactions/page";
import NotificationsPage from "@/app/(app)/notifications/page";
import SplitRunDetailPage from "@/app/(app)/split-runs/[id]/page";
import KycPage from "@/app/(app)/onboarding/kyc/page";
import { RunNowModal } from "@/components/split-rules/run-now-modal";
import { AppShell } from "@/components/layout/app-shell";
import { SectionErrorBoundary } from "@/components/ui/section-error-boundary";
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal";
import { WalletFormModal } from "@/components/destinations/wallet-form-modal";
import { BeneficiaryFormModal } from "@/components/destinations/beneficiary-form-modal";
import { NavigationFeedbackProvider } from "@/context/navigation-feedback-context";
import { SessionProvider } from "@/context/session-context";
import { assertSafeRenderedOutput, setAllowExpectedError } from "@/test/setup";

const routerPushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: routerPushMock,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: "run-fixture-001" }),
}));

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => {
  server.resetHandlers();
  routerPushMock.mockReset();
});
afterAll(() => server.close());

function installBaseHandlers(overrides?: {
  kycStatus?: string;
  income?: Record<string, unknown> | null;
  setupChecklist?: Record<string, boolean>;
  wallets?: unknown[];
  rules?: unknown[];
  transactions?: unknown[];
  salaryBalanceKobo?: number;
  salaryReceivedKobo?: number | null;
  splitAllocationAmount?: number;
  forceError?: boolean;
}) {
  const kycStatus = overrides?.kycStatus ?? "not_started";
  const hasIncomeOverride = overrides && "income" in overrides;
  const incomePayload = hasIncomeOverride
    ? overrides.income ?? null
    : { employerName: "Talent Nation", monthlyAmount: 85000000, paydayDay: 28 };
  const salaryBalance = overrides?.salaryBalanceKobo ?? (kycStatus === "approved" ? 85000000 : 0);
  const salaryReceived =
    overrides && "salaryReceivedKobo" in overrides
      ? overrides.salaryReceivedKobo
      : kycStatus === "approved"
        ? 85000000
        : 0;
  server.use(
    http.get("/api/auth/session", () =>
      HttpResponse.json({
        authenticated: true,
        user: { id: "u1", firstName: "Ade", lastName: "Obi", email: "ade@example.com", kycStatus },
        onboarding: { kycStatus },
      }),
    ),
    http.get("/api/proxy/kyc/countries", () =>
      overrides?.forceError
        ? HttpResponse.json({ message: "Provider down" }, { status: 503 })
        : HttpResponse.json([
            {
              code: "NG",
              name: "Nigeria",
              dialCode: "+234",
              currency: "NGN",
              region: "nigeria",
              methods: ["bvn", "nin"],
            },
          ]),
    ),
    http.get("/api/proxy/kyc/status", () =>
      HttpResponse.json({
        status: kycStatus,
        currentStep: kycStatus === "not_started" ? "identity" : "profile",
        countryCode: "NG",
        profileCompleted: kycStatus === "not_started",
      }),
    ),
    http.get("/api/proxy/categories", () =>
      HttpResponse.json([
        { id: "c1", name: "Emergency", slug: "emergency" },
        { id: "c2", name: "Rent", slug: "rent" },
      ]),
    ),
    http.get("/api/proxy/banks", () =>
      HttpResponse.json([
        { code: "058", name: "GTBank" },
        { code: "044", name: "Access Bank" },
      ]),
    ),
    http.get("/api/proxy/wallets/accent-colors", () =>
      HttpResponse.json([
        { key: "green", hex: "#22A447" },
        { key: "orange", hex: "#F5582A" },
        { key: "purple", hex: "#8B3DF5" },
        { key: "blue", hex: "#4BA3F2" },
      ]),
    ),
    http.post("/api/proxy/beneficiaries/resolve", () =>
      HttpResponse.json({ accountName: "Ada Lovelace" }),
    ),
    http.get("/api/proxy/salary-account", () =>
      HttpResponse.json({
        status: kycStatus === "approved" ? "active" : "not_issued",
        accountNumber: kycStatus === "approved" ? "1029384756" : null,
        accountName: kycStatus === "approved" ? "Ade Obi" : null,
        bankName: kycStatus === "approved" ? "Providus Bank" : null,
        balance: salaryBalance,
      }),
    ),
    http.get("/api/proxy/setup/income", () =>
      HttpResponse.json({ income: incomePayload }),
    ),
    http.get("/api/proxy/setup/progress", () =>
      HttpResponse.json({
        onboarding: {
          kycStatus,
          setupChecklist: overrides?.setupChecklist ?? {
            salaryDateSet: Boolean(incomePayload),
            hasWallet: (overrides?.wallets ?? []).length > 0,
            hasBeneficiary: false,
            hasSplitRule: (overrides?.rules ?? []).length > 0,
            completed: false,
          },
          progress: { percent: 50 },
        },
      }),
    ),
    http.get("/api/proxy/notifications", () =>
      HttpResponse.json({ items: [], unreadCount: 0 }),
    ),
    http.get("/api/proxy/dashboard/summary", () =>
      overrides?.forceError
        ? HttpResponse.json({ message: "Server crashed" }, { status: 500 })
        : HttpResponse.json({
            kycStatus,
            salaryAccount: { status: kycStatus === "approved" ? "active" : "not_issued", balance: salaryBalance },
            income: incomePayload,
            salaryAccountBalance: salaryBalance,
            salaryReceived,
            splitAllocation: {
              amount: overrides?.splitAllocationAmount ?? (kycStatus === "approved" ? 20000000 : 0),
              activeRules: (overrides?.rules ?? []).length,
              percentOfSalary: 0,
            },
            totalInWallets: kycStatus === "approved" ? 20000000 : 0,
            salaryRemaining: salaryBalance,
            partition: {
              baselineSalary: incomePayload ? (incomePayload.monthlyAmount as number) : null,
              toWallets: kycStatus === "approved" ? 20000000 : 0,
              toBeneficiaries: 0,
              remaining: salaryBalance,
            },
            paydayDay: incomePayload ? (incomePayload.paydayDay as number) : null,
          }),
    ),
    http.get("/api/proxy/dashboard/cash-flow", () => HttpResponse.json([])),
    http.get("/api/proxy/wallets", () =>
      overrides?.forceError
        ? HttpResponse.json({ message: "Bad gateway" }, { status: 502 })
        : HttpResponse.json(overrides?.wallets ?? []),
    ),
    http.get("/api/proxy/wallets/activity", () =>
      HttpResponse.json({ items: [], meta: { total: 0, page: 1, limit: 10, totalPages: 1 } }),
    ),
    http.get("/api/proxy/beneficiaries", () =>
      HttpResponse.json({ items: [], meta: { total: 0, page: 1, limit: 10, totalPages: 1 } }),
    ),
    http.get("/api/proxy/split-rules/summary", () =>
      HttpResponse.json({ monthlySalaryBaseline: 85000000 }),
    ),
    http.get("/api/proxy/split-rules", () =>
      overrides?.forceError
        ? HttpResponse.json({ message: "Failed to load rules" }, { status: 500 })
        : HttpResponse.json({
            items: overrides?.rules ?? [],
            meta: { total: (overrides?.rules ?? []).length, page: 1, limit: 100, totalPages: 1 },
          }),
    ),
    http.get("/api/proxy/split-runs", () =>
      HttpResponse.json({ items: [], meta: { total: 0, page: 1, limit: 10, totalPages: 1 } }),
    ),
    http.get("/api/proxy/transactions", () =>
      overrides?.forceError
        ? HttpResponse.json({ message: "Transactions unavailable" }, { status: 503 })
        : HttpResponse.json({
            items: overrides?.transactions ?? [],
            meta: {
              total: (overrides?.transactions ?? []).length,
              page: 1,
              limit: 10,
              totalPages: 1,
            },
          }),
    ),
  );
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SessionProvider>{ui}</SessionProvider>
    </QueryClientProvider>,
  );
}

describe("MSW screen state tests", () => {
  it("renders Dashboard loading, empty, and pre-KYC gated states", async () => {
    installBaseHandlers({ kycStatus: "not_started", wallets: [], transactions: [] });
    renderWithProviders(<DashboardPage />);

    expect(screen.getByText(/Good (Morning|Afternoon|Evening)/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("No Wallets yet")).toBeInTheDocument();
      expect(screen.getByText("No activity yet")).toBeInTheDocument();
    });
    const runNowBtn = screen.getByRole("button", { name: /Run Now/i });
    expect(runNowBtn).toHaveAttribute("aria-disabled", "true");
    expect(screen.getAllByText(/Complete KYC verification to unlock Run Now/i).length).toBeGreaterThan(0);
  });

  it("renders Dashboard error state on 500 and populated success state", async () => {
    installBaseHandlers({ forceError: true });
    const { unmount } = renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Server error").length).toBeGreaterThan(0);
    });
    unmount();

    installBaseHandlers({
      kycStatus: "approved",
      wallets: [
        {
          id: "w1",
          name: "Emergency Fund",
          accentColor: "green",
          balance: 20000000,
          targetAmount: 50000000,
        },
      ],
      transactions: [
        {
          id: "t1",
          reference: "PAY-001",
          destinationName: "Emergency Fund",
          type: "wallet_allocation",
          status: "success",
          signedAmount: -20000000,
          createdAt: "2026-03-01T10:00:00Z",
        },
      ],
    });
    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getAllByText("₦850,000.00").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Emergency Fund").length).toBeGreaterThan(0);
    });
  });

  it("renders Destinations empty and populated states with informational target note", async () => {
    installBaseHandlers({ wallets: [] });
    const { unmount } = renderWithProviders(<DestinationsPage />);
    await waitFor(() => {
      expect(screen.getByText("No Wallets created")).toBeInTheDocument();
    });
    unmount();

    installBaseHandlers({
      wallets: [
        {
          id: "w1",
          name: "Rent Reserve",
          accentColor: "blue",
          balance: 15000000,
          targetAmount: 30000000,
          categoryName: "Rent & Housing",
        },
      ],
    });
    renderWithProviders(<DestinationsPage />);
    await waitFor(() => {
      expect(screen.getByText("Rent Reserve")).toBeInTheDocument();
      expect(screen.getByText(/Target is informational only/i)).toBeInTheDocument();
    });
  });

  it("renders Split Rules empty, error, and populated states without Draft tab", async () => {
    installBaseHandlers({ rules: [] });
    const { unmount } = renderWithProviders(<SplitRulesPage />);
    await waitFor(() => {
      expect(screen.getByText("No split rules created")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Draft" })).not.toBeInTheDocument();
    unmount();

    installBaseHandlers({ forceError: true });
    renderWithProviders(<SplitRulesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Server error").length).toBeGreaterThan(0);
    });
  });

  it("renders Transactions empty, error, and populated states", async () => {
    installBaseHandlers({ transactions: [] });
    const { unmount } = renderWithProviders(<TransactionsPage />);
    await waitFor(() => {
      expect(screen.getByText("No transactions available")).toBeInTheDocument();
    });
    unmount();

    installBaseHandlers({
      transactions: [
        {
          id: "t2",
          reference: "PAY-9901",
          destinationName: "Talent Nation Payroll",
          type: "salary",
          status: "success",
          signedAmount: 85000000,
          createdAt: "2026-03-01T10:00:00Z",
        },
      ],
    });
    renderWithProviders(<TransactionsPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Talent Nation Payroll").length).toBeGreaterThan(0);
      expect(screen.getAllByText("+₦850,000.00").length).toBeGreaterThan(0);
    });
  });

  it("derives Nigeria KYC path from saved country without asking region twice", async () => {
    installBaseHandlers({ kycStatus: "not_started" });
    renderWithProviders(<KycPage />);
    await waitFor(() => {
      expect(screen.getByText("Nigeria Identity Verification")).toBeInTheDocument();
    });
    expect(screen.queryByText(/Select Verification Region/i)).not.toBeInTheDocument();
  });

  it(
    "shows polite slow-request message after 5 seconds when response takes 6 seconds",
    async () => {
      installBaseHandlers({ transactions: [] });
      server.use(
        http.get("/api/proxy/transactions", async () => {
          await delay(6000);
          return HttpResponse.json({
            items: [
              {
                id: "t-slow",
                reference: "PAY-SLOW-01",
                destinationName: "Talent Nation Payroll",
                type: "salary",
                status: "success",
                signedAmount: 85000000,
                createdAt: "2026-03-01T10:00:00Z",
              },
            ],
            meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
          });
        }),
      );

      renderWithProviders(<TransactionsPage />);
      expect(screen.getByLabelText(/Loading content/i)).toHaveAttribute("aria-busy", "true");

      await waitFor(
        () => {
          expect(
            screen.getByText(/Still working, this is taking longer than usual/i),
          ).toBeInTheDocument();
        },
        { timeout: 6500 },
      );

      await waitFor(
        () => {
          expect(screen.getAllByText("Talent Nation Payroll").length).toBeGreaterThan(0);
        },
        { timeout: 4000 },
      );
    },
    15000,
  );

  it("aborts client requests with REQUEST_TIMEOUT after timeout expires", async () => {
    installBaseHandlers({});
    server.use(
      http.get("/api/proxy/transactions", async () => {
        await delay(400);
        return HttpResponse.json({ items: [] });
      }),
    );

    let caught: unknown = null;
    try {
      await apiRequest("/transactions", { timeoutMs: 40 });
    } catch (err) {
      caught = err;
    }

    expect(caught).not.toBeNull();
    expect(normalizeError(caught).title).toBe("Request timed out");
  });

  it("shows Not set without fake ₦850,000 baseline, fake remainder, or percentages when income is null", async () => {
    const fixedRule = {
      id: "r-fixed",
      name: "Rent Save",
      priority: 1,
      destinationType: "wallet",
      walletId: "w1",
      destinationName: "Rent Wallet",
      method: "fixed",
      value: 10000000,
      status: "active",
      createdAt: "2026-12-01T10:00:00Z",
    };

    installBaseHandlers({
      kycStatus: "approved",
      income: null,
      wallets: [{ id: "w1", name: "Rent Wallet", accentColor: "green", balance: 0 }],
      rules: [fixedRule],
      salaryBalanceKobo: 0,
      salaryReceivedKobo: null,
      splitAllocationAmount: 0,
    });

    const { unmount } = renderWithProviders(<SplitRulesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Not set").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/850,000/)).not.toBeInTheDocument();
    expect(screen.queryByText(/750,000/)).not.toBeInTheDocument();
    expect(screen.queryByText(/% of Salary/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Set expected salary/i)).toBeInTheDocument();
    unmount();

    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/Configured per cycle/i)).toBeInTheDocument();
    });
    expect(screen.getByText("₦100,000.00")).toBeInTheDocument();
    expect(screen.getByText(/Allocated this cycle \(confirmed\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/% of (Salary|Expected Salary)/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/850,000/)).not.toBeInTheDocument();
  });

  it("uses real expected income consistently across Split Rules and Dashboard without green projected remainder", async () => {
    const rule100k = {
      id: "r-100k",
      name: "Savings Rule",
      priority: 1,
      destinationType: "wallet",
      walletId: "w1",
      destinationName: "Savings Wallet",
      method: "fixed",
      value: 10000000,
      status: "active",
      createdAt: "2026-12-01T10:00:00Z",
    };

    installBaseHandlers({
      kycStatus: "approved",
      income: { employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 },
      wallets: [{ id: "w1", name: "Savings Wallet", accentColor: "green", balance: 0 }],
      rules: [rule100k],
      salaryBalanceKobo: 0,
      salaryReceivedKobo: null,
      splitAllocationAmount: 0,
    });

    const { unmount } = renderWithProviders(<SplitRulesPage />);
    await waitFor(() => {
      expect(screen.getByText("Expected monthly salary (from your setup)")).toBeInTheDocument();
    });
    expect(screen.getByText("₦200,000")).toBeInTheDocument();
    const projectedLabel = screen.getByText("Projected remainder (not real funds)");
    expect(projectedLabel.nextElementSibling).toHaveTextContent("₦100,000");
    expect(projectedLabel.nextElementSibling).not.toHaveClass("text-status-success");
    expect(screen.getByText(/50% of Expected Salary/i)).toBeInTheDocument();
    unmount();

    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/50% of Expected Salary/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Allocated this cycle \(confirmed\):/i).parentElement).toHaveTextContent("₦0.00");
  });

  it("drives Dashboard onboarding banner from setupChecklist across KYC and completion states", async () => {
    for (const [status, cta] of [
      ["not_started", /Start KYC/i],
      ["in_progress", /Resume KYC/i],
      ["pending_review", /View KYC Status/i],
      ["action_required", /Update KYC/i],
      ["rejected", /Resubmit KYC/i],
    ] as const) {
      installBaseHandlers({ kycStatus: status, income: null });
      const { unmount } = renderWithProviders(<DashboardPage />);
      await waitFor(() => {
        expect(screen.getByRole("link", { name: cta })).toBeInTheDocument();
      });
      unmount();
    }

    installBaseHandlers({
      kycStatus: "approved",
      income: { employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 },
      setupChecklist: {
        salaryDateSet: true,
        hasWallet: true,
        hasBeneficiary: false,
        hasSplitRule: false,
        completed: false,
      },
    });
    const { unmount } = renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(
        screen.getByText("Finish setting up your salary splits (2 of 4 steps done)"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/Verify your identity to get a salary account/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Approved$/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Continue setup/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Create First Recipient\/Beneficiary/i }),
      ).toBeInTheDocument();
    });
    unmount();

    installBaseHandlers({
      kycStatus: "approved",
      income: { employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 },
      setupChecklist: {
        salaryDateSet: true,
        hasWallet: true,
        hasBeneficiary: true,
        hasSplitRule: true,
        completed: true,
      },
    });
    renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText("Salary Account Balance")).toBeInTheDocument();
    });
    expect(screen.queryByRole("region", { name: "Onboarding status" })).not.toBeInTheDocument();
  }, 15000);

  it("renders Wallet and Beneficiary modals with placeholders, unique colors, formatted target, checkbox default, and single button", async () => {
    installBaseHandlers({ kycStatus: "approved" });
    server.use(
      http.post("/api/proxy/wallets", () => HttpResponse.json({ id: "w-new" }, { status: 201 })),
    );

    const { unmount } = renderWithProviders(
      <WalletFormModal open onOpenChange={vi.fn()} />,
    );

    expect(screen.getByText("Select category")).toBeInTheDocument();
    expect(screen.getByText("Select color")).toBeInTheDocument();

    const saveWalletButtons = screen.getAllByRole("button", { name: /^Save Wallet$/i });
    expect(saveWalletButtons).toHaveLength(1);
    expect(saveWalletButtons[0]).toHaveClass("w-full", "whitespace-nowrap");

    const walletRuleCheckbox = screen.getByRole("checkbox", {
      name: /Create a split rule for this next/i,
    });
    expect(walletRuleCheckbox).toBeChecked();

    fireEvent.change(screen.getByLabelText(/Target Amount/i), { target: { value: "1000000" } });
    expect(screen.getByLabelText(/Target Amount/i)).toHaveValue("1,000,000");

    fireEvent.change(screen.getByLabelText(/Target Amount/i), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText(/Wallet Name/i), { target: { value: "School Fees" } });
    fireEvent.click(saveWalletButtons[0]!);

    await waitFor(() => {
      expect(screen.getByText("Target amount must be greater than zero")).toBeInTheDocument();
    });
    expect(screen.getByText("Select a category")).toBeInTheDocument();
    expect(screen.getByText("Select an accent color")).toBeInTheDocument();
    unmount();

    renderWithProviders(<BeneficiaryFormModal open onOpenChange={vi.fn()} />);
    expect(
      screen.getByText(/Saving a beneficiary never initiates a transfer/i),
    ).toBeInTheDocument();
    const saveBenButtons = screen.getAllByRole("button", { name: /^Save Beneficiary$/i });
    expect(saveBenButtons).toHaveLength(1);
    expect(saveBenButtons[0]).toHaveClass("w-full", "whitespace-nowrap");
    expect(
      screen.getByRole("checkbox", { name: /Create a split rule for this next/i }),
    ).toBeChecked();
  });

  it("never shows Identity Approved modal when liveness status is pending_review", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob(["selfie"], { type: "image/jpeg" }));
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:mock-selfie"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });

    installBaseHandlers({ kycStatus: "in_progress" });
    server.use(
      http.get("/api/proxy/kyc/status", () =>
        HttpResponse.json({
          status: "in_progress",
          currentStep: "liveness",
          countryCode: "NG",
          profileCompleted: true,
          identityCompleted: true,
          steps: { identity: { method: "nin", status: "passed" } },
        }),
      ),
      http.post("/api/proxy/kyc/liveness", () =>
        HttpResponse.json({
          status: "pending_review",
          message: "Your submission has been received and is awaiting review.",
        }),
      ),
    );

    const { unmount } = renderWithProviders(<KycPage />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Allow Camera & Start/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Allow Camera & Start/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Take shot" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Take shot" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Submit Selfie" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit Selfie" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Verification Under Review" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("heading", { name: "Identity Approved" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue to Setup Checklist" })).not.toBeInTheDocument();
    expect(document.querySelector(".kyc-sunburst")).toBeNull();
    unmount();

    server.use(
      http.post("/api/proxy/kyc/liveness", () =>
        HttpResponse.json({
          status: "approved",
          method: "nin",
        }),
      ),
    );
    renderWithProviders(<KycPage />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Allow Camera & Start/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Allow Camera & Start/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Take shot" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Take shot" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Submit Selfie" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit Selfie" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Identity Approved" })).toBeInTheDocument();
    });
    expect(
      screen.getByText("Your NIN and liveness check have been authenticated by the provider."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close dialog" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue to Setup Checklist" })).toBeInTheDocument();
    expect(document.querySelector(".kyc-sunburst")).not.toBeNull();
  });

  it("renders real object destinations, notifications, under-half auto-split notice, unknown enums, and section error boundaries safely", async () => {
    const realTxFixture = {
      data: [
        {
          id: "tx-fixture-001",
          reference: "PAY-20261206-RLP4VG",
          type: "salary_credit",
          status: "success",
          title: "Transfer from Talent Nation Payroll",
          direction: "in",
          amount: 10000000,
          signedAmount: 10000000,
          fee: 0,
          currency: "NGN",
          category: null,
          destination: { type: "salary_account", id: null, name: "Salary Account" },
          narration: "Monthly salary credit",
          createdAt: "2026-12-06T08:20:35.753Z",
          completedAt: "2026-12-06T08:20:35.753Z",
        },
      ],
      pagination: { total: 1, page: 1, limit: 5, pages: 1 },
    };

    const realNotificationsFixture = {
      data: [
        {
          id: "notif-fixture-001",
          type: "salary_received",
          title: "Money received",
          body: "₦100,000.00 arrived in your salary account. It wasn't split automatically because it's less than half your expected salary. Tap Run Now to split it.",
          data: { autoSplit: false, transactionId: "tx-fixture-001" },
          read: false,
          readAt: null,
          createdAt: "2026-12-06T08:20:36.137Z",
        },
        {
          id: "notif-fixture-002",
          type: "salary_account_issued",
          title: "Your salary account is ready",
          body: "Your dedicated PaySplit salary account (Sterling bank) is ready. Open Account Details to share it with your employer.",
          data: { status: "active" },
          read: false,
          readAt: null,
          createdAt: "2026-12-06T07:37:35.471Z",
        },
        {
          id: "notif-fixture-003",
          type: "kyc_approved",
          title: "Identity verified",
          body: "Your identity is verified. Next, set up your salary partitions to start splitting.",
          data: { nextStep: "setup" },
          read: false,
          readAt: null,
          createdAt: "2026-12-06T07:37:33.093Z",
        },
      ],
      pagination: { total: 3, page: 1, limit: 4, pages: 1 },
      unreadCount: 3,
    };

    installBaseHandlers({
      kycStatus: "approved",
      income: { employerName: "Talent Nation", monthlyAmount: 25000000, paydayDay: 25 },
      salaryBalanceKobo: 10000000,
      salaryReceivedKobo: 10000000,
      splitAllocationAmount: 0,
      wallets: [{ id: "wal-fixture-1", name: "Emergency Fund", accentColor: "green", balance: 0 }],
      rules: [
        {
          id: "rule-fixture-1",
          name: "Emergency Save",
          priority: 1,
          destinationType: "wallet",
          walletId: "wal-fixture-1",
          destinationName: "Emergency Fund",
          method: "fixed",
          value: 5000000,
          status: "active",
        },
      ],
    });

    server.use(
      http.get("/api/proxy/transactions", () => HttpResponse.json(realTxFixture)),
      http.get("/api/proxy/transactions/tx-fixture-001", () =>
        HttpResponse.json({ transaction: realTxFixture.data[0] }),
      ),
      http.get("/api/proxy/notifications", () => HttpResponse.json(realNotificationsFixture)),
    );

    const dashRender = renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Salary Account").length).toBeGreaterThan(0);
    });
    assertSafeRenderedOutput(dashRender.container);
    expect(screen.queryByRole("link", { name: /^Salary Account$/i })).toBeNull();
    expect(screen.getAllByText(/\+?₦100,000\.00/).length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        "This credit was below half of your expected monthly salary, so it was not split automatically. Use Run Now.",
      ),
    ).toBeInTheDocument();
    const runNowButtons = screen.getAllByRole("button", { name: /Run Now/i });
    expect(
      runNowButtons.some((btn) => btn.getAttribute("aria-disabled") === "false"),
    ).toBe(true);
    dashRender.unmount();

    const txRender = renderWithProviders(<TransactionsPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Salary Account").length).toBeGreaterThan(0);
    });
    assertSafeRenderedOutput(txRender.container);
    expect(screen.queryByRole("link", { name: /^Salary Account$/i })).toBeNull();
    expect(screen.getAllByText(/\+?₦100,000\.00/).length).toBeGreaterThan(0);
    txRender.unmount();

    const detailRender = renderWithProviders(
      <TransactionDetailModal
        transactionId="tx-fixture-001"
        fallbackTx={realTxFixture.data[0]}
        open
        onOpenChange={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText("Salary Credit")).toBeInTheDocument();
    });
    assertSafeRenderedOutput(detailRender.container);
    expect(screen.getByText("Salary Account")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Salary Account$/i })).toBeNull();
    expect(screen.getByText(/\+?₦100,000\.00/)).toBeInTheDocument();
    detailRender.unmount();

    const unknownRender = renderWithProviders(
      <TransactionDetailModal
        transactionId={null}
        fallbackTx={{
          id: "tx-unknown",
          reference: "PAY-UNK-01",
          type: "mystery_adjustment",
          direction: "sideways",
          status: "queued_vendor",
          amount: 10000000,
          signedAmount: 10000000,
          destination: { type: "wallet", id: "wal-fixture-1", name: "Emergency Fund" },
        }}
        open
        onOpenChange={vi.fn()}
      />,
    );
    expect(screen.getByText("Mystery Adjustment")).toBeInTheDocument();
    expect(screen.getByText("Queued Vendor")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Emergency Fund" })).toHaveAttribute(
      "href",
      "/destinations/wallets/wal-fixture-1",
    );
    unknownRender.unmount();

    const notifRender = renderWithProviders(<NotificationsPage />);
    await waitFor(() => {
      expect(screen.getByText("Money received")).toBeInTheDocument();
    });
    assertSafeRenderedOutput(notifRender.container);
    expect(screen.getByRole("link", { name: /View transaction/i })).toHaveAttribute(
      "href",
      "/transactions?transactionId=tx-fixture-001",
    );
    expect(screen.getByRole("link", { name: /^Run Now$/i })).toHaveAttribute(
      "href",
      "/split-rules?action=run-now",
    );
    notifRender.unmount();

    const bellRender = renderWithProviders(
      <NavigationFeedbackProvider>
        <AppShell>
          <div>Shell Child</div>
        </AppShell>
      </NavigationFeedbackProvider>,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Notifications, 3 unread/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Notifications, 3 unread/i }));
    await waitFor(() => {
      expect(screen.getByText("Money received")).toBeInTheDocument();
    });
    assertSafeRenderedOutput(bellRender.container);
    expect(screen.getByRole("link", { name: /View transaction/i })).toHaveAttribute(
      "href",
      "/transactions?transactionId=tx-fixture-001",
    );
    bellRender.unmount();

    setAllowExpectedError(true);
    function BrokenWidget() {
      throw new Error("Widget render boom");
      return null;
    }
    const boundaryRender = render(
      <div>
        <SectionErrorBoundary sectionLabel="Broken Section">
          <BrokenWidget />
        </SectionErrorBoundary>
        <div>Healthy sibling still mounted</div>
      </div>,
    );
    expect(screen.getByText("Healthy sibling still mounted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Try again/i })).toBeInTheDocument();
    boundaryRender.unmount();
  });

  it("renders GET /split-runs/{id} real shape consistently across SplitRunDetail, SplitRules history, RunNowModal, Dashboard, and Transactions", async () => {
    const realRunFixture = {
      id: "run-fixture-001",
      trigger: "manual",
      status: "completed",
      baseAmount: 19995000,
      availableAmount: 19995000,
      toWallets: 10000000,
      toBeneficiaries: 5000000,
      fees: 5000,
      skipped: [
        {
          ruleId: "rule-skipped-001",
          ruleName: "Holiday Savings",
          requestedAmount: 8000000,
          availableAmount: 4990000,
          reason: "Insufficient funds remaining",
        },
      ],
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

    installBaseHandlers({
      kycStatus: "approved",
      income: { employerName: "Acme Ltd", monthlyAmount: 20000000, paydayDay: 25 },
      salaryBalanceKobo: 4990000,
      salaryReceivedKobo: 19995000,
      splitAllocationAmount: 15000000,
      wallets: [
        { id: "wal-edu-001", name: "School fees", balance: 10000000, accentColor: "blue" },
      ],
      rules: [
        {
          id: "rule-wallet-001",
          name: "Education Wallet Rule",
          priority: 1,
          destinationType: "wallet",
          walletId: "wal-edu-001",
          destinationName: "School fees",
          method: "fixed",
          value: 10000000,
          status: "active",
        },
      ],
      transactions: realRunFixture.transactions,
    });

    server.use(
      http.get("/api/proxy/split-runs", () =>
        HttpResponse.json({
          data: [realRunFixture],
          pagination: { total: 1, page: 1, limit: 10, pages: 1 },
        }),
      ),
      http.get("/api/proxy/split-runs/run-fixture-001", () => HttpResponse.json(realRunFixture)),
      http.post("/api/proxy/split-runs", () => HttpResponse.json(realRunFixture, { status: 201 })),
      http.get("/api/proxy/transactions/tx-ben-001", () =>
        HttpResponse.json(realRunFixture.transactions[1]),
      ),
    );

    const runRender = renderWithProviders(<SplitRunDetailPage />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Manual run" })).toBeInTheDocument();
    });
    assertSafeRenderedOutput(runRender.container);
    expect(screen.getAllByText("Successful").length).toBeGreaterThan(0);
    expect(screen.getByText("₦150,000")).toBeInTheDocument();
    expect(screen.getByText("₦199,950")).toBeInTheDocument();
    expect(screen.getAllByText(/₦49,900/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Fees")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /Requested/i })).toBeNull();
    expect(screen.getByText("Education Wallet Rule")).toBeInTheDocument();
    expect(screen.getByText("Rule no longer exists")).toBeInTheDocument();
    expect(screen.queryByText("#—")).toBeNull();
    expect(screen.getByText("Holiday Savings")).toBeInTheDocument();
    expect(screen.getByText("Insufficient funds remaining")).toBeInTheDocument();

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Ada Obi");
    expect(rows[1]).toHaveTextContent("School fees");
    expect(screen.getByRole("link", { name: "Ada Obi" })).toHaveAttribute(
      "href",
      "/destinations/beneficiaries/ben-edu-001",
    );
    expect(screen.getByRole("link", { name: "School fees" })).toHaveAttribute(
      "href",
      "/destinations/wallets/wal-edu-001",
    );

    fireEvent.click(screen.getAllByRole("button", { name: "View Receipt" })[0]!);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Transaction Details" })).toBeInTheDocument();
    });
    runRender.unmount();

    const rulesRender = renderWithProviders(<SplitRulesPage />);
    await waitFor(() => {
      expect(screen.getByText("Split Execution History")).toBeInTheDocument();
      expect(screen.getByText("Manual run")).toBeInTheDocument();
    });
    assertSafeRenderedOutput(rulesRender.container);
    expect(screen.getByText("Successful")).toBeInTheDocument();
    rulesRender.unmount();

    const modalRender = renderWithProviders(
      <RunNowModal
        open
        onOpenChange={vi.fn()}
        availableBalanceKobo={19995000}
        rules={[
          {
            id: "rule-wallet-001",
            name: "Education Wallet Rule",
            priority: 1,
            destinationType: "wallet",
            destinationId: "wal-edu-001",
            destinationName: "School fees",
            method: "fixed",
            value: 10000000,
            status: "active",
            createdAt: "2026-12-01T10:00:00Z",
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Run Split/i }));
    await waitFor(() => {
      expect(screen.getByText(/Manual run Outcome/i)).toBeInTheDocument();
    });
    assertSafeRenderedOutput(modalRender.container);
    expect(screen.getAllByText("Successful").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₦49,900/).length).toBeGreaterThanOrEqual(2);
    modalRender.unmount();

    const dashAfterRun = renderWithProviders(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/₦49,900/).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/₦150,000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₦100,000/).length).toBeGreaterThan(0);
    assertSafeRenderedOutput(dashAfterRun.container);
    dashAfterRun.unmount();

    const txAfterRun = renderWithProviders(<TransactionsPage />);
    await waitFor(() => {
      expect(screen.getAllByText("School fees").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Ada Obi").length).toBeGreaterThan(0);
    });
    assertSafeRenderedOutput(txAfterRun.container);
    txAfterRun.unmount();

    server.use(
      http.get("/api/proxy/split-runs/run-fixture-001", () =>
        HttpResponse.json({
          id: "run-zero-missing",
          trigger: "unknown_trigger",
          status: "mystery_status",
          availableAmount: 0,
          toWallets: 0,
          toBeneficiaries: 0,
          fees: 0,
          baseAmount: null,
          skipped: [],
          transactions: [],
        }),
      ),
    );
    const missingRender = renderWithProviders(<SplitRunDetailPage />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Unknown Trigger" })).toBeInTheDocument();
    });
    expect(screen.getByText("Mystery Status")).toBeInTheDocument();
    expect(screen.getByText("not available")).toBeInTheDocument();
    expect(screen.queryByText("Fees")).toBeNull();
    const zeroRemainingEl = screen.getByText("Remaining in Salary Account").nextElementSibling;
    expect(zeroRemainingEl?.className).not.toContain("text-status-success");
    missingRender.unmount();
  }, 15000);
});
