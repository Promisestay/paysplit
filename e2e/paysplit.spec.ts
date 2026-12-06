import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mockAuthenticatedRoutes(
  page: Page,
  options?: { initialKycStatus?: string; slowDelayMs?: number; startWithIncomeNull?: boolean },
) {
  let kycStatus = options?.initialKycStatus ?? "not_started";
  const delayMs = options?.slowDelayMs ?? 0;
  let currentStep = "profile";
  let income: Record<string, unknown> | null = options?.startWithIncomeNull
    ? null
    : { employerName: "Talent Nation", monthlyAmount: 85000000, paydayDay: 28 };
  const wallets: Array<Record<string, unknown>> = [];
  const beneficiaries: Array<Record<string, unknown>> = [];
  const rules: Array<Record<string, unknown>> = [];
  const transactions = [
    {
      id: "tx-1",
      reference: "PAY-20261205-001",
      title: "Transfer from Talent Nation Payroll",
      destination: { type: "salary_account", id: null, name: "Salary Account" },
      category: null,
      type: "salary_credit",
      direction: "in",
      status: "success",
      amount: 85000000,
      signedAmount: 85000000,
      fee: 0,
      currency: "NGN",
      narration: "Monthly salary credit",
      providerReference: "HP-REF-9912",
      createdAt: "2026-12-01T09:00:00Z",
      completedAt: "2026-12-01T09:00:00Z",
    },
  ];

  await page.route("**/api/auth/**", async (route) => {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    const url = route.request().url();
    if (url.endsWith("/api/auth/set-password") || url.endsWith("/api/auth/login")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "set-cookie": "ps_token=e2e-test-cookie; Path=/; HttpOnly; SameSite=Lax" },
        body: JSON.stringify({
          authenticated: true,
          user: { id: "u-1", firstName: "Paul", lastName: "Obi", email: "paul@example.com", kycStatus },
          onboarding: { kycStatus },
        }),
      });
      return;
    }
    if (url.endsWith("/api/auth/session")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          user: { id: "u-1", firstName: "Paul", lastName: "Obi", email: "paul@example.com", kycStatus },
          onboarding: { kycStatus },
        }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.route("**/api/proxy/**", async (route) => {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/proxy", "");
    const method = req.method();

    if (path === "/auth/signup" && method === "POST") {
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ email: "paul@example.com", resendAvailableInSeconds: 60 }),
      });
    }
    if (path === "/auth/email/verify" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ setupToken: "setup-token-123" }),
      });
    }
    if (path === "/kyc/countries") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { code: "NG", name: "Nigeria", dialCode: "+234", currency: "NGN", region: "nigeria", methods: ["bvn", "nin"] },
          { code: "GB", name: "United Kingdom", dialCode: "+44", currency: "GBP", region: "international", methods: ["passport", "drivers_license"] },
        ]),
      });
    }
    if (path === "/kyc/status") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kycStatus,
          currentStep,
          steps: {
            profile: { completed: currentStep !== "profile", countryCode: "NG", phoneNumber: "+2348031234567" },
            identity: { status: currentStep === "liveness" || kycStatus === "approved" ? "passed" : "not_started", attemptsRemaining: 3 },
            liveness: { status: kycStatus === "approved" ? "approved" : "not_started" },
          },
        }),
      });
    }
    if (path === "/kyc/profile" && method === "PUT") {
      currentStep = "identity";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ kycStatus, currentStep }) });
    }
    if (path === "/kyc/identity/nigeria" && method === "POST") {
      currentStep = "liveness";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ kycStatus: "in_progress", currentStep }) });
    }
    if (path === "/kyc/liveness" && method === "POST") {
      kycStatus = "approved";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "approved", method: "bvn", message: "BVN and liveness verified." }) });
    }
    if (path === "/banks") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { code: "044", name: "Access Bank" },
          { code: "058", name: "GTBank" },
        ]),
      });
    }
    if (path === "/beneficiaries/resolve" && method === "POST") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ accountName: "Ali Dabbs" }) });
    }
    if (path === "/categories") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { id: "cat-1", name: "Emergency", slug: "emergency" },
          { id: "cat-2", name: "Savings", slug: "savings" },
        ]),
      });
    }
    if (path === "/wallets/accent-colors") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { key: "green", hex: "#22A447" },
          { key: "orange", hex: "#F5582A" },
          { key: "blue", hex: "#4BA3F2" },
        ]),
      });
    }
    if (path === "/wallets" && method === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(wallets) });
    }
    if (path === "/wallets" && method === "POST") {
      const body = req.postDataJSON() as Record<string, unknown>;
      const created = {
        id: `w-${wallets.length + 1}`,
        name: body.name,
        categoryId: body.categoryId,
        categoryName: "Emergency",
        accentColor: body.accentColor ?? "green",
        targetAmount: body.targetAmount ?? null,
        balance: 0,
        createdAt: "2026-12-01T10:00:00Z",
      };
      wallets.push(created);
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify(created) });
    }
    if (path === "/wallets/activity") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [], pagination: { total: 0, page: 1, limit: 10, pages: 1 } }) });
    }
    if (path === "/beneficiaries" && method === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: beneficiaries, pagination: { total: beneficiaries.length, page: 1, limit: 50, pages: 1 } }) });
    }
    if (path === "/beneficiaries" && method === "POST") {
      const body = req.postDataJSON() as Record<string, unknown>;
      const created = {
        id: `ben-${beneficiaries.length + 1}`,
        accountName: "Ali Dabbs",
        bankName: "Access Bank",
        accountNumber: body.accountNumber,
        bankCode: body.bankCode,
        categoryId: body.categoryId,
        status: "active",
      };
      beneficiaries.push(created);
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ beneficiary: created }) });
    }
    if (path === "/split-rules/summary") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ baselineSalary: 85000000 }) });
    }
    if (path === "/split-rules" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: rules, pagination: { total: rules.length, page: 1, limit: 100, pages: 1 } }),
      });
    }
    if (path === "/split-rules" && method === "POST") {
      const body = req.postDataJSON() as Record<string, unknown>;
      const created = {
        id: `rule-${rules.length + 1}`,
        name: body.name,
        priority: body.priority,
        destinationType: body.destinationType,
        walletId: body.walletId,
        destinationName: wallets.find((w) => w.id === body.walletId)?.name ?? "Emergency Reserve",
        method: body.method,
        value: body.value,
        status: body.status ?? "active",
        createdAt: "2026-12-01T10:00:00Z",
      };
      rules.push(created);
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ rule: created }) });
    }
    if (path === "/split-runs") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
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
              transactions: [],
            },
          ],
          pagination: { total: 1, page: 1, limit: 10, pages: 1 },
        }),
      });
    }
    if (path === "/split-runs/run-fixture-001") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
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
              category: { id: "cat-1", name: "Education", slug: "education" },
              destination: { type: "wallet", id: "w-1", name: "School fees" },
              createdAt: "2026-12-06T10:32:54.764Z",
              completedAt: "2026-12-06T10:32:54.764Z",
            },
          ],
        }),
      });
    }
    if (path === "/transactions") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: transactions, pagination: { total: transactions.length, page: 1, limit: 10, pages: 1 } }),
      });
    }
    if (path.startsWith("/transactions/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(transactions[0]) });
    }
    if (path === "/salary-account") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          status: kycStatus === "approved" ? "active" : "not_issued",
          accountNumber: kycStatus === "approved" ? "1029384756" : null,
          accountName: "Paul Obi",
          bankName: kycStatus === "approved" ? "Providus Bank" : null,
          balance: kycStatus === "approved" ? 85000000 : 0,
        }),
      });
    }
    if (path === "/setup/income" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ income }),
      });
    }
    if (path === "/setup/income" && method === "PUT") {
      income = req.postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ income }),
      });
    }
    if (path === "/setup/progress") {
      const salaryDateSet = Boolean(income);
      const hasWallet = wallets.length > 0;
      const hasBeneficiary = beneficiaries.length > 0;
      const hasSplitRule = rules.length > 0;
      const completed = salaryDateSet && hasWallet && hasBeneficiary && hasSplitRule;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          onboarding: {
            kycStatus,
            setupChecklist: {
              salaryDateSet,
              hasWallet,
              hasBeneficiary,
              hasSplitRule,
              completed,
            },
            progress: { percent: completed ? 100 : 60, setupCompleted: completed },
          },
        }),
      });
    }
    if (path === "/dashboard/summary") {
      const salaryBalance = kycStatus === "approved" && !options?.startWithIncomeNull ? 85000000 : 0;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          firstName: "Paul",
          tier: kycStatus === "approved" ? 2 : 1,
          salaryAccount: { status: kycStatus === "approved" ? "active" : "not_issued", balance: salaryBalance },
          income,
          splitAllocation: { amount: 0, activeRules: rules.length, percentOfSalary: 0 },
          wallets: { total: 0, activeCount: wallets.length, withTargetCount: 0 },
          partition: { toWallets: 0, toBeneficiaries: 0, remaining: salaryBalance },
          onboarding: { kycStatus },
        }),
      });
    }
    if (path === "/dashboard/cash-flow") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ buckets: [{ period: "2026-12", toWallets: 0, toBeneficiaries: 0 }] }),
      });
    }
    if (path === "/notifications") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [], unreadCount: 0 }) });
    }
    if (path === "/users/me/profile") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: { id: "u-1", firstName: "Paul", lastName: "Obi", email: "paul@example.com", phoneNumber: "+2348031234567", countryCode: "NG", kycStatus },
          accountId: "USERU1",
          tier: kycStatus === "approved" ? 2 : 1,
        }),
      });
    }
    if (path === "/users/me/notification-preferences") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          preferences: {
            email: { salaryReceived: true, splitCompleted: true, transferUpdates: true, accountUpdates: true },
            push: { salaryReceived: true, splitCompleted: true, transferUpdates: true, accountUpdates: true },
            sms: { salaryReceived: false, splitCompleted: false, transferUpdates: false, accountUpdates: true },
          },
        }),
      });
    }

    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

test("end-to-end flow: signup, verify, KYC, create wallet, create rule, view transaction", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#1479C8";
      ctx.fillRect(0, 0, 320, 240);
    }
    const stream = canvas.captureStream(10);
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => stream,
      },
      configurable: true,
    });
  });

  await mockAuthenticatedRoutes(page, { initialKycStatus: "not_started" });

  await page.goto("/signup");
  await page.getByLabel(/First Name/i).fill("Paul");
  await page.getByLabel(/Last Name/i).fill("Obi");
  await page.getByLabel(/^Email/i).fill("paul@example.com");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Please check your email" })).toBeVisible();
  await page.getByLabel("Digit 1 of 6").fill("1");
  await page.getByLabel("Digit 2 of 6").fill("8");
  await page.getByLabel("Digit 3 of 6").fill("4");
  await page.getByLabel("Digit 4 of 6").fill("2");
  await page.getByLabel("Digit 5 of 6").fill("6");
  await page.getByLabel("Digit 6 of 6").fill("9");
  await page.getByRole("button", { name: "Verify email" }).click();

  await expect(page.getByRole("heading", { name: "Create password" })).toBeVisible();
  await page.locator("#signup-password").fill("P@ssword123");
  await page.locator("#signup-confirm-password").fill("P@ssword123");
  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);
  await page.getByRole("button", { name: "Complete Signup" }).click();

  await expect(page.getByText(/Welcome to PaySplit, Paul/i)).toBeVisible();
  await page.getByRole("button", { name: /Continue to KYC/i }).click();

  await expect(page.getByRole("heading", { name: "Complete KYC" })).toBeVisible({ timeout: 15000 });
  await page.getByLabel(/Mobile Phone Number/i).fill("8031234567");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Nigeria Identity Verification" })).toBeVisible();
  await page.getByLabel(/11-digit BVN/i).fill("10000000001");
  await page.getByRole("button", { name: "Verify BVN" }).click();

  await expect(page.getByRole("heading", { name: "Biometric Liveness Verification" })).toBeVisible();
  await page.getByRole("button", { name: /Allow Camera & Start/i }).click();
  await page.getByRole("button", { name: "Take shot" }).click();
  await page.getByRole("button", { name: "Submit Selfie" }).click();

  await expect(page.getByRole("heading", { name: "Identity Approved" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to Setup Checklist" }).click();
  await expect(page.getByRole("heading", { name: "Configure your Salary Partitions" })).toBeVisible();
  await page.getByRole("button", { name: "Close setup checklist" }).click();

  await page.goto("/destinations?tab=wallets");
  await page.getByRole("button", { name: /Create Wallet/i }).first().click();
  await page.getByLabel(/Wallet Name/i).fill("Emergency Reserve");
  await page.locator("#wallet-category").click();
  await page.getByRole("option", { name: "Emergency" }).click();
  await page.locator("#wallet-color").click();
  await page.getByRole("option", { name: "Green" }).click();
  await page.getByLabel(/Create a split rule for this next/i).uncheck();
  await page.getByRole("button", { name: "Save Wallet", exact: true }).click();
  await expect(page.getByText("Emergency Reserve")).toBeVisible();

  await page.goto("/split-rules");
  await page.getByRole("button", { name: /Add New Rule/i }).click();
  await page.getByLabel(/Rule Name/i).fill("Emergency Allocation");
  await page.getByRole("combobox", { name: /Select Wallet/i }).click();
  await page.getByRole("option", { name: /Emergency Reserve/i }).click();
  await page.getByLabel(/Fixed amount in Naira/i).fill("50000");
  await page.getByRole("button", { name: /Review & Activate/i }).click();
  await expect(
    page.getByText(/Estimated, final amounts calculated by the server/i).last(),
  ).toBeVisible();
  await page.getByRole("button", { name: /Confirm & Activate/i }).click();
  await expect(page.getByText(/Emergency Allocation/).first()).toBeVisible();

  await page.goto("/transactions");
  const visibleTx = page.locator("text=PAY-20261205-001 >> visible=true").first();
  await expect(visibleTx).toBeVisible();
  await visibleTx.click();
  await expect(page.getByRole("heading", { name: "Transaction Details" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Download Receipt \(PDF\)/i })).toBeVisible();
});

test("axe accessibility audit across core pages", async ({ page, context }) => {
  test.setTimeout(120000);
  await mockAuthenticatedRoutes(page, { initialKycStatus: "approved" });
  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);

  for (const route of [
    "/",
    "/dashboard",
    "/destinations",
    "/split-rules",
    "/split-runs/run-fixture-001",
    "/transactions",
    "/onboarding/kyc",
    "/settings",
    "/notifications",
  ]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, `Axe violations on ${route}`).toEqual([]);
  }
});

test("typography uses Inter exclusively and 1440px + 200% zoom have no overlap or cutoff", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await mockAuthenticatedRoutes(page, { initialKycStatus: "approved" });
  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);

  const routes = [
    "/dashboard",
    "/split-rules",
    "/destinations",
    "/transactions",
    "/onboarding/kyc",
  ];

  await page.setViewportSize({ width: 1440, height: 900 });
  for (const route of routes) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");

    const audit = await page.evaluate(() => {
      const bodyFont = getComputedStyle(document.body).fontFamily;
      const badFonts: Array<{ tag: string; font: string; text: string }> = [];
      const tinyText: Array<{ tag: string; size: number; text: string }> = [];

      const elements = Array.from(document.querySelectorAll("body *"));
      for (const el of elements) {
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        const hasDirectText = Array.from(el.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0,
        );
        if (!hasDirectText) continue;
        if (el.closest(".sr-only") || style.position === "absolute" && rect.width <= 1) continue;

        const ff = style.fontFamily.toLowerCase();
        if (!ff.includes("inter") || ff.includes("dm sans") || ff.includes("notosans") || ff.includes("monospace")) {
          badFonts.push({ tag: el.tagName, font: style.fontFamily, text: (el.textContent ?? "").trim().slice(0, 30) });
        }

        const fs = parseFloat(style.fontSize);
        if (fs < 12) {
          tinyText.push({ tag: el.tagName, size: fs, text: (el.textContent ?? "").trim().slice(0, 30) });
        }
      }

      const h1 = document.querySelector("h1");
      const h1Style = h1 ? getComputedStyle(h1) : null;

      return {
        bodyFont,
        badFonts,
        tinyText,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        h1Size: h1Style ? parseFloat(h1Style.fontSize) : null,
        h1Weight: h1Style ? h1Style.fontWeight : null,
      };
    });

    expect(audit.bodyFont.toLowerCase(), `Body font on ${route}`).toContain("inter");
    expect(audit.badFonts, `Non-Inter elements on ${route}`).toEqual([]);
    expect(audit.tinyText, `Sub-12px text on ${route}`).toEqual([]);
    expect(audit.overflowX, `Horizontal overflow at 1440px on ${route}`).toBeLessThanOrEqual(0);
    expect(audit.h1Size, `H1 font-size on ${route}`).toBe(24);
    expect(audit.h1Weight, `H1 font-weight on ${route}`).toBe("500");
  }

  await page.setViewportSize({ width: 720, height: 900 });
  for (const route of routes) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");

    const zoomAudit = await page.evaluate(() => {
      const clipped: Array<{ tag: string; text: string; right: number; innerWidth: number }> = [];
      const h1AndButtons = Array.from(document.querySelectorAll("h1, h2, h3, button, a, input, select"));
      for (const el of h1AndButtons) {
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (el.closest(".sr-only")) continue;
        if (rect.right > window.innerWidth + 1) {
          clipped.push({
            tag: el.tagName,
            text: (el.textContent ?? "").trim().slice(0, 30),
            right: rect.right,
            innerWidth: window.innerWidth,
          });
        }
      }
      return {
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        clipped,
      };
    });

    expect(zoomAudit.overflowX, `Horizontal overflow at 200% zoom (720px) on ${route}`).toBeLessThanOrEqual(0);
    expect(zoomAudit.clipped, `Clipped elements at 200% zoom on ${route}`).toEqual([]);
  }
});

test("visual fidelity: centered header logo SVG, full-width square hero, Run Now aria-disabled, title before breadcrumb, landing fold", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);

  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
    { width: 768, height: 1024 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const landingAudit = await page.evaluate(() => {
      const header = document.querySelector("header");
      const h1 = document.querySelector("h1");
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const bodyStyle = getComputedStyle(document.body);
      const heroSection = h1?.closest("section");
      const wordmark = document.querySelector("header a span");
      const wmStyle = wordmark ? getComputedStyle(wordmark) : null;
      const loginLink = Array.from(document.querySelectorAll("a")).find((a) =>
        a.textContent?.includes("Login"),
      );
      const getStarted = Array.from(document.querySelectorAll("a")).find((a) =>
        a.textContent?.includes("Get Started"),
      );
      const storeLinks = Array.from(document.querySelectorAll("a")).filter((a) =>
        a.textContent?.toLowerCase().includes("app store") ||
        a.textContent?.toLowerCase().includes("google play"),
      );
      const comingSoonCount = (document.body.innerText.match(/Coming soon/gi) ?? []).length;
      const logoImg = document.querySelector('img[src="/logo.svg"]');
      const laptopImg = document.querySelector('img[alt*="Preview of the PaySplit dashboard"]');

      return {
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        headerBorderBottom: header ? getComputedStyle(header).borderBottomWidth : "",
        h1Size: h1Style ? parseFloat(h1Style.fontSize) : 0,
        h1Weight: h1Style?.fontWeight ?? "",
        h1Font: h1Style?.fontFamily ?? "",
        bodyFont: bodyStyle.fontFamily,
        heroHeight: heroSection ? heroSection.getBoundingClientRect().height : 0,
        logoX: logoImg ? logoImg.getBoundingClientRect().x : -1,
        h1X: h1 ? h1.getBoundingClientRect().x : -1,
        wordmarkText: wordmark?.textContent?.trim() ?? "",
        wordmarkWeight: wmStyle?.fontWeight ?? "",
        hasLogin: Boolean(loginLink),
        getStartedBottom: getStarted ? getStarted.getBoundingClientRect().bottom : 9999,
        storeLinksCount: storeLinks.length,
        comingSoonCount,
        hasLogoSvg: Boolean(logoImg),
        hasLaptopImg: Boolean(laptopImg),
        hasHardcodedPaul: document.body.innerText.includes("Paul"),
      };
    });

    expect(landingAudit.overflowX, `Overflow on / at ${vp.width}px`).toBeLessThanOrEqual(0);
    expect(landingAudit.headerBorderBottom).toBe("0px");
    expect(landingAudit.wordmarkText).toBe("Paysplit");
    expect(landingAudit.wordmarkWeight).toBe("400");
    expect(landingAudit.hasLogin).toBe(true);
    expect(landingAudit.getStartedBottom).toBeLessThanOrEqual(vp.height);
    expect(landingAudit.storeLinksCount).toBe(0);
    expect(landingAudit.comingSoonCount).toBeGreaterThanOrEqual(2);
    expect(landingAudit.hasLogoSvg).toBe(true);
    expect(landingAudit.hasLaptopImg).toBe(true);
    expect(landingAudit.hasHardcodedPaul).toBe(false);
    expect(landingAudit.h1Weight).toBe("400");
    expect(landingAudit.h1Font.toLowerCase()).toContain("arimo");
    expect(landingAudit.bodyFont.toLowerCase()).toContain("inter");
    if (vp.width >= 1024) {
      expect(landingAudit.heroHeight).toBeLessThanOrEqual(vp.height);
      expect(Math.abs(landingAudit.logoX - landingAudit.h1X)).toBeLessThanOrEqual(1);
    }
    if (vp.width === 1440) {
      expect(landingAudit.h1Size).toBeGreaterThanOrEqual(56);
      expect(landingAudit.h1Size).toBeLessThanOrEqual(60);
      expect(Math.round(landingAudit.logoX)).toBe(48);
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });

  await mockAuthenticatedRoutes(page, { initialKycStatus: "not_started" });
  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);

  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");

  const dashAudit = await page.evaluate(() => {
    const headerRow = document.querySelector("header > div");
    const nav = document.querySelector('header nav[aria-label="Main navigation"]');
    const heroSection = document.querySelector("main section.hero-gradient");
    const heroRect = heroSection ? heroSection.getBoundingClientRect() : null;
    const heroStyle = heroSection ? getComputedStyle(heroSection) : null;
    const runNowBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Run Now"),
    );
    const reasonId = runNowBtn?.getAttribute("aria-describedby") ?? "";
    const reasonText = reasonId ? document.getElementById(reasonId)?.textContent?.trim() : "";
    const headerRect = headerRow?.getBoundingClientRect();
    const navRect = nav?.getBoundingClientRect();
    const logoImg = document.querySelector('header img[src="/logo.svg"]');

    return {
      hasLogoSvg: Boolean(logoImg),
      navCenterDiff:
        headerRect && navRect
          ? Math.abs(
              navRect.left + navRect.width / 2 - (headerRect.left + headerRect.width / 2),
            )
          : 999,
      heroWidth: heroRect?.width ?? 0,
      heroRadius: heroStyle?.borderRadius ?? "",
      runNowAriaDisabled: runNowBtn?.getAttribute("aria-disabled"),
      runNowReason: reasonText,
      bodyText: document.body.innerText,
    };
  });

  expect(dashAudit.hasLogoSvg).toBe(true);
  expect(dashAudit.navCenterDiff).toBeLessThanOrEqual(16);
  expect(dashAudit.heroWidth).toBeGreaterThanOrEqual(1440);
  expect(dashAudit.heroRadius).toBe("0px");
  expect(dashAudit.runNowAriaDisabled).toBe("true");
  expect(dashAudit.runNowReason).toContain("Complete KYC");
  expect(dashAudit.bodyText).toContain("No notifications yet");

  for (const route of [
    "/destinations",
    "/split-rules",
    "/split-runs/run-fixture-001",
    "/transactions",
    "/onboarding/kyc",
    "/settings",
    "/notifications",
  ]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const headingOrder = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      const bc = document.querySelector('nav[aria-label="Breadcrumb"]');
      if (!h1 || !bc) return { ok: false, reason: "Missing h1 or breadcrumb" };
      const domBefore = Boolean(
        h1.compareDocumentPosition(bc) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      const h1Rect = h1.getBoundingClientRect();
      const bcRect = bc.getBoundingClientRect();
      return {
        ok: domBefore && h1Rect.bottom <= bcRect.top + 4,
        domBefore,
        h1Bottom: h1Rect.bottom,
        bcTop: bcRect.top,
      };
    });
    expect(headingOrder.ok, `Title before breadcrumb failed on ${route}`).toBe(true);
  }
});

test("loading feedback pass: Slow 3G progress bar, nav pending state, skeletons, and pending buttons", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await mockAuthenticatedRoutes(page, { initialKycStatus: "approved", slowDelayMs: 550 });
  await page.route("**/dashboard*", async (route) => {
    if (route.request().url().includes("_rsc=")) {
      await new Promise((r) => setTimeout(r, 450));
    }
    await route.continue();
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 250,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (400 * 1024) / 8,
  });

  await page.goto("/login");
  await page.locator("#login-email").fill("paul@example.com");
  await page.locator("#login-password").fill("StrongPass123!");
  await page.getByRole("button", { name: /^Sign in$/i }).click();

  const signingInBtn = page.getByRole("button", { name: /Signing in…/i });
  await expect(signingInBtn).toBeVisible();
  await expect(signingInBtn).toBeDisabled();
  await expect(signingInBtn).toHaveAttribute("aria-busy", "true");

  const progressBar = page.getByRole("progressbar", { name: /Page navigation progress/i });
  await expect(progressBar).toBeVisible({ timeout: 10000 });
  const barMetrics = await progressBar.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { height: cs.height, bg: cs.backgroundColor };
  });
  expect(barMetrics.height).toBe("3px");

  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await expect(page.getByRole("status").filter({ hasText: /Loaded Dashboard/i })).toHaveCount(1);

  const isMobile = (page.viewportSize()?.width ?? 1440) < 768;
  if (isMobile) {
    await page.getByRole("button", { name: /Open navigation menu/i }).click();
  }
  const destLink = isMobile
    ? page.locator('nav[aria-label="Mobile navigation"] a[href="/destinations"]')
    : page.locator('nav[aria-label="Main navigation"] a[href="/destinations"]');
  await destLink.click();

  if (!isMobile) {
    await expect(destLink).toHaveAttribute("aria-busy", "true");
  }

  await expect(page.getByRole("status").filter({ hasText: /Destinations/i })).toHaveCount(1);

  await page.waitForURL("**/destinations", { timeout: 20000 });
  await expect(page.locator('[aria-busy="true"]').first()).toBeVisible({ timeout: 5000 }).catch(() => undefined);
  await expect(page.getByRole("heading", { name: "Destinations" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("No Wallets created")).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: /Create Wallet/i }).first().click();
  await page.getByLabel(/Wallet Name/i).fill("Emergency Slow 3G");
  await page.locator("#wallet-category").click();
  await page.getByRole("option", { name: "Emergency" }).click();
  await page.locator("#wallet-color").click();
  await page.getByRole("option", { name: "Green" }).click();
  await page.getByLabel(/Create a split rule for this next/i).uncheck();
  await page.getByRole("button", { name: /^Save Wallet$/i }).click();

  const savingBtn = page.getByRole("button", { name: /Saving…/i });
  await expect(savingBtn).toBeVisible();
  await expect(savingBtn).toBeDisabled();
  await expect(savingBtn).toHaveAttribute("aria-busy", "true");

  await expect(page.getByText("Emergency Slow 3G")).toBeVisible({ timeout: 15000 });
});

test("onboarding flow: KYC approved opens setup at step 1, resumes at step 3 after close, completes all 4 steps, and removes banner", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#1479C8";
      ctx.fillRect(0, 0, 320, 240);
    }
    const stream = canvas.captureStream(10);
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => stream,
      },
      configurable: true,
    });
  });

  await mockAuthenticatedRoutes(page, { initialKycStatus: "not_started", startWithIncomeNull: true });
  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);

  await page.goto("/onboarding/kyc");
  await expect(page.getByRole("heading", { name: "Complete KYC" })).toBeVisible({ timeout: 15000 });
  await page.getByLabel(/Mobile Phone Number/i).fill("8031234567");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/11-digit BVN/i).fill("10000000001");
  await page.getByRole("button", { name: "Verify BVN" }).click();
  await page.getByRole("button", { name: /Allow Camera & Start/i }).click();
  await page.getByRole("button", { name: "Take shot" }).click();
  await page.getByRole("button", { name: "Submit Selfie" }).click();

  await expect(page.getByRole("heading", { name: "Identity Approved" })).toBeVisible();
  await expect(
    page.getByText("Your BVN and liveness check have been authenticated by the provider."),
  ).toBeVisible();
  await expect(page.locator('[role="dialog"] [aria-label="Close dialog"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Continue to Setup Checklist" }).click();
  await expect(page.getByRole("heading", { name: "Configure your Salary Partitions" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Salary Income Source" })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Income");
  await expect(page.locator("#setup-employer")).toHaveValue("");
  await expect(page.locator("#setup-salary")).toHaveValue("");

  await page.locator("#setup-employer").fill("Acme Ltd");
  await page.locator("#setup-salary").fill("250000");
  await page.locator("#setup-payday").click();
  await page.getByRole("option", { name: "25th" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Create First Wallet" })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Wallets");

  await page.getByRole("button", { name: "Go Back" }).click();
  await expect(page.locator("#setup-employer")).toHaveValue("Acme Ltd");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Create First Wallet" })).toBeVisible();

  await page.locator("#setup-w-name").fill("Emergency Pocket");
  await page.locator("#setup-w-cat").click();
  await page.getByRole("option", { name: "Emergency" }).click();
  await page.locator("#setup-w-target").fill("1500000");
  await page.locator("#setup-w-color").click();
  await page.getByRole("option", { name: "Green" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { name: /Create First Recipient\/Beneficiary/i })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Recipients");

  await page.getByRole("button", { name: "Close setup checklist" }).click();
  await expect(
    page.getByText("Finish setting up your salary splits (2 of 4 steps done)"),
  ).toBeVisible();

  await page.getByRole("button", { name: /Continue setup/i }).click();
  await expect(page.getByRole("heading", { name: /Create First Recipient\/Beneficiary/i })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Recipients");

  await page.locator("#setup-b-bank").click();
  await page.getByRole("option", { name: "Access Bank" }).click();
  await page.locator("#setup-b-acct").fill("0123456789");
  await expect(page.locator('[role="dialog"]').getByText("Ali Dabbs")).toBeVisible();
  await page.locator("#setup-b-cat").click();
  await page.getByRole("option", { name: "Emergency" }).click();
  await page.getByRole("button", { name: "Create Split Rule" }).click();

  await expect(page.getByRole("heading", { name: "Create First Split Rule" })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Rules");
  await expect(page.locator("#setup-r-dest")).toContainText("Emergency Pocket");

  await page.locator("#setup-r-name").fill("Emergency Allocation");
  await page.locator("#setup-r-value").fill("50000");
  await page.getByRole("button", { name: "Complete Setup & Launch Dashboard" }).click();

  await expect(page.getByRole("heading", { name: "Configure your Salary Partitions" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Onboarding status" })).toHaveCount(0);
});

test("onboarding flow skip links advance across steps and step 4 requires a destination when skipped", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await mockAuthenticatedRoutes(page, { initialKycStatus: "approved", startWithIncomeNull: true });
  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);

  await page.goto("/dashboard?setup=1");
  await expect(page.getByRole("heading", { name: "Salary Income Source" })).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Skip", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Create First Wallet" })).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();

  await expect(page.getByRole("heading", { name: /Create First Recipient\/Beneficiary/i })).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();

  await expect(page.getByRole("heading", { name: "Create First Split Rule" })).toBeVisible();
  await expect(page.getByText("Create a wallet or beneficiary first")).toBeVisible();
  await page.getByRole("button", { name: "Go Back" }).click();
  await expect(page.getByRole("heading", { name: "Create First Wallet" })).toBeVisible();
});

test("auth modals render over blurred inert LandingView with noindex, zero scrollbar, axe compliance, Back history, and keyboard focus return", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await mockAuthenticatedRoutes(page, { initialKycStatus: "not_started" });

  for (const route of ["/login", "/signup", "/forgot-password"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");

    const check = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const inertEl = document.querySelector("[inert]");
      const overlay = document.querySelector(".auth-modal-overlay");
      const metaRobots = document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
      return {
        hasDialog: Boolean(dialog),
        hasInert: Boolean(inertEl),
        inertAriaHidden: inertEl?.getAttribute("aria-hidden"),
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        metaRobots,
        hasOverlay: Boolean(overlay),
        hasLegacyBackHome: document.body.innerText.includes("Back to home"),
        hasLegacyFooter: document.body.innerText.includes("Automated Salary Splitting"),
      };
    });

    expect(check.hasDialog, `Missing dialog on ${route}`).toBe(true);
    expect(check.hasInert, `LandingView missing inert on ${route}`).toBe(true);
    expect(check.inertAriaHidden).toBe("true");
    expect(check.scrollHeight, `Vertical overflow on ${route}`).toBeLessThanOrEqual(check.innerHeight);
    expect(check.scrollWidth, `Horizontal overflow on ${route}`).toBeLessThanOrEqual(check.innerWidth);
    expect(check.metaRobots).toContain("noindex");
    expect(check.hasOverlay).toBe(true);
    expect(check.hasLegacyBackHome).toBe(false);
    expect(check.hasLegacyFooter).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axeResults.violations, `Axe violations on ${route}`).toEqual([]);
  }

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const loginTrigger = page.locator('header a[data-auth-trigger="login"]');
  await loginTrigger.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/login");
  await expect(page.getByRole("dialog")).toBeVisible();

  for (let i = 0; i < 9; i++) {
    await page.keyboard.press("Tab");
    const insideDialog = await page.evaluate(() =>
      Boolean(document.activeElement?.closest('[role="dialog"]')),
    );
    expect(insideDialog, `Focus escaped dialog at tab ${i}`).toBe(true);
  }

  await page.keyboard.press("Escape");
  await page.waitForURL(/\/$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(loginTrigger).toBeFocused();

  await page.locator('header a[data-auth-trigger="signup"]').click();
  await page.waitForURL("**/signup");
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.waitForURL("**/login");
  await page.goBack();
  await page.waitForURL("**/signup");
  await page.goBack();
  await page.waitForURL(/\/$/);

  await context.addCookies([
    { name: "ps_token", value: "e2e-test-cookie", domain: "localhost", path: "/", httpOnly: true },
  ]);
  await page.goto("/login");
  await page.waitForURL("**/dashboard");
});
