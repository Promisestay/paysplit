# PaySplit Web App — Architecture, API & Product Decisions

## 1. API Summary & Live Sandbox Probe Results

- **Base URL**: `https://paysplit-be-dev-14573850302.europe-west1.run.app` (versioned under `/api/v1/*`, health at `/api/v1/health`).
- **OpenAPI Spec**: Extracted from Swagger UI (`swagger-ui-init.js`) and saved to [`docs/openapi.json`](docs/openapi.json) (67 paths, 26 request DTO schemas).
- **CORS Probe Result**:
  - Tested `OPTIONS` preflight and `GET /api/v1/health` against both `Origin: http://localhost:3000` and `Origin: https://paysplit-web.vercel.app`.
  - The API returns `access-control-allow-origin: <Origin>`, `access-control-allow-credentials: true`, `access-control-allow-methods: GET,HEAD,PUT,PATCH,POST,DELETE`, and `access-control-allow-headers: Authorization,Content-Type`.
  - **Crucial finding**: Custom headers such as `Idempotency-Key` are NOT in `access-control-allow-headers` for direct browser CORS requests, and direct client calls would require storing the JWT in client-accessible storage. Therefore, all authenticated API traffic will go through a **Next.js Route Handler BFF proxy** (`/api/proxy/[...path]`) storing the JWT in `httpOnly`, `Secure`, `SameSite=Lax` cookies.
- **Auth Scheme**:
  - `bearer` JWT (`Authorization: Bearer <token>`).
  - **3-step registration**:
    1. `POST /api/v1/auth/signup` (`{ firstName, lastName, email }`) -> `201` `{ message, email, resendAvailableInSeconds }` (emails a 6-digit code; `409` on duplicate email).
    2. `POST /api/v1/auth/email/verify` (`{ email, code }`) -> `200` returns a short-lived `setupToken` (`401` on invalid/expired code; invalidated after 5 wrong attempts).
    3. `POST /api/v1/auth/password/set` (`Authorization: Bearer <setupToken>`, `{ password, confirmPassword }`) -> `200` returns `accessToken`, `user`, and `onboarding`.
  - **Login**: `POST /api/v1/auth/login` (`{ email, password, rememberMe }`). `rememberMe: true` issues a 30-day token. Unfinished signups return `401` with `code: "ACCOUNT_SETUP_INCOMPLETE"` and resend a verification code.
  - **No `/auth/refresh` endpoint**: OpenAPI defines `/auth/login`, `/auth/me`, `/auth/logout` (revokes all tokens for the user), `/auth/password/change` (returns a new token), and `/auth/password/forgot|verify-code|reset`, with no refresh token or refresh endpoint.
- **Money Representation**:
  - All monetary values on the wire are **integer minor units (kobo)** for NGN (`₦850,000 = 85000000` kobo).
  - `SplitRule.value` when `method === "percentage"` is a number up to 2 decimal places (`0 < value <= 100`).
- **Rate Limiting & Error Shape**:
  - Live responses include `x-ratelimit-limit: 1000`, `x-ratelimit-remaining`, `x-ratelimit-reset`, and stricter throttling on `/auth/*` (`429 Too many requests, please try again later`).
  - Confirmed NestJS error payload shape:
    - Validation (`400`): `{ statusCode: 400, message: string[], error: "Bad Request" }`
    - Auth/Business errors (`401`, `403`, `409`, `422`, `429`, `503`): `{ statusCode: number, message: string | string[], error?: string, code?: string }`
  - Known business error codes documented in OpenAPI: `ACCOUNT_SETUP_INCOMPLETE`, `INVALID_CURRENT_PASSWORD`, `PASSWORD_UNCHANGED`, `IDENTITY_NOT_FOUND`, `NAME_MISMATCH`, `DOB_MISMATCH`, `ATTEMPTS_EXCEEDED`, `PROVIDER_UNAVAILABLE`, `SALARY_ACCOUNT_IDENTITY_NOT_NEEDED`, `ID_ALREADY_USED`, `NAME_LOCKED`, `INVALID_PHONE`, `WALLET_NAME_TAKEN`, `INVALID_CATEGORY`, `WALLET_NOT_EMPTY`, `INSUFFICIENT_BALANCE`, `ACCOUNT_NOT_FOUND`, `UNKNOWN_BANK`, `BANK_LOOKUP_UNAVAILABLE`, `BENEFICIARY_EXISTS`, `DESTINATION_HAS_RULE`, `ALLOCATION_EXCEEDS_SALARY`, `DESTINATION_NOT_FOUND`, `INVALID_RULE_VALUE`, `SALARY_ACCOUNT_NOT_ACTIVE`, `NO_ACTIVE_RULES`, `NOTHING_TO_SPLIT`, `SIMULATION_DISABLED`, `KYC_REQUIRED`.
- **Live Sandbox Verification (Observed Responses)**:
  - **Auth & Onboarding**: Verified `POST /auth/signup` -> 6-digit email OTP -> `POST /auth/email/verify` -> `setupToken` -> `POST /auth/password/set` returns `{ accessToken, tokenType, expiresIn, user, onboarding }` with `onboarding.progress.percent = 34` and `nextStep: "kyc"`.
  - **KYC Sandbox (`PUT /kyc/profile`, `POST /kyc/identity/nigeria`)**:
    - Confirmed `PUT /kyc/profile` expects `{ countryCode, phoneNumber }` (in E.164 format, e.g. `+2348031234567`), despite Swagger referencing `UpdateProfileDto`.
    - Confirmed `GET /kyc/status` returns `{ kycStatus, currentStep, steps: { profile: { completed, countryCode, phoneNumber, currencyCode }, identity: { status, region, method, maskedIdNumber, failureReason, attemptsRemaining }, liveness: { status, failureReason, attemptsRemaining } } }`.
    - Confirmed the KYC provider's sandbox passing test BVN returns `200` (`identity.status: "passed"`, masked ID format, `currentStep: "liveness"`), whereas an invalid BVN returns `422 IDENTITY_NOT_FOUND`. Sandbox test values come from the provider documentation and are omitted from this repository.
    - Note on `liveness` & `simulate-credit`: Pre-KYC `POST /salary-account/simulate-credit` returns `403` with `code: "KYC_REQUIRED"` (`"Complete identity verification (KYC) to use this feature."`), confirming backend gating enforcement. Completing `POST /kyc/liveness` requires a live camera selfie match against the provider record.
  - **Live Nested Payload Shapes**:
    - `GET /dashboard/summary` nests `{ salaryAccount, income, splitAllocation: { amount, activeRules, percentOfSalary }, wallets: { total, activeCount, withTargetCount }, nextSplitRun: { date, fundStatus }, partition: { baselineSalary, toWallets, toBeneficiaries, remaining, remainingPercent }, onboarding }`.
    - `GET /dashboard/cash-flow` returns `{ from, to, granularity, buckets: [{ period, inflow, toWallets, toBeneficiaries, movedBack }] }`.
    - `GET /setup/income` returns `{ income: ... | null }`.
    - `GET /users/me/notification-preferences` returns `{ preferences: { push, sms, email }, topics, deliveredChannels: ["email"] }`.
    - Paginated list endpoints return `{ data: [...], pagination: { total, page, limit, pages } }`.
    - All frontend hooks and screens were aligned to these exact shapes while keeping lenient Zod `.passthrough()` parsing.
- **Pagination**:
  - Query parameters `page` (1-based, default `1`) and `limit` (1–100, default `10`).

---

## 2. Spec-vs-Reality, API-vs-PRD & Design-vs-PRD Decisions

1. **Missing Response Schemas in `docs/openapi.json`**:
   - Almost all `200`/`201` responses in `docs/openapi.json` lack OpenAPI response schemas (`description` only).
   - **Decision**: Use `openapi-typescript` + `openapi-fetch` for typed endpoints, parameters, and request DTOs, and pair every endpoint with **Zod response schemas** in `src/lib/api/schemas/` validated at the boundary. During implementation, as soon as a test user completes verification in the sandbox, we will log/verify live JSON payloads and tighten any schema fields without breaking UI components.
2. **Swagger Metadata Quirks (`type: "object", nullable: true`)**:
   - `CreateWalletDto.targetAmount`, `UpdateWalletDto.targetAmount`, and `UpdateBeneficiaryDto.narration` appear in `openapi.json` as `type: "object", nullable: true` (NestJS Swagger metadata artifact for `number | null` and `string | null`).
   - **Decision**: Override these in our typed client wrapper / Zod form DTOs as `number | null` (kobo) and `string | null` respectively.
3. **3-Step Signup vs PRD Single-Form Signup**:
   - PRD FR-01 describes a registration form with first name, last name, email, password, and confirm password. The live API's `POST /auth/signup` accepts ONLY `{ firstName, lastName, email }` and requires `POST /auth/email/verify` -> `setupToken` before `POST /auth/password/set` accepts `{ password, confirmPassword }`.
   - **Decision**: Follow the API's authoritative 3-step sequence (`Account Info -> 6-digit Email Verification -> Set Password & Confirm Password -> Welcome Modal`) rather than collecting a password upfront that would have to be stored client-side across email verification (and lost on tab close/refresh). This also handles `401 ACCOUNT_SETUP_INCOMPLETE` logins seamlessly.
4. **Categories Source of Truth**:
   - PRD lists 8 Wallet categories and 7 Beneficiary categories, whereas `GET /api/v1/categories` returns 11 shared UUID categories (`Emergency`, `Savings`, `Vacation`, `Investment`, `Rent & Housing`, `Food & Drinks`, `Family Support`, `Tax & Compliance`, `Education`, `Utilities`, `Other`).
   - **Decision**: Drive all category dropdowns from `GET /api/v1/categories` (sending `categoryId` UUID) so client forms never trigger `422 INVALID_CATEGORY`.
5. **Wallet Fields (`accentColor` vs `description`)**:
   - PRD mentions optional `description` and omits color; Figma & API `CreateWalletDto` require `accentColor` (from `GET /wallets/accent-colors`) and omit `description`.
   - **Decision**: Render `name`, `categoryId`, `accentColor`, and optional `targetAmount` (+ `"No Targeted Amount"` toggle). Omit an unbacked `description` field rather than faking persistence.
6. **Beneficiary Fields (Server-Resolved Name)**:
   - PRD lists `Beneficiary name` as an input; API `CreateBeneficiaryDto` omits it (`"The account name is resolved server-side; the client does not send it."`).
   - **Decision**: Resolve account name live via `POST /api/v1/beneficiaries/resolve` on the 10th NUBAN digit (and explicit verify button fallback), display the resolved `accountName` with a green check for user confirmation before saving, and clearly explain that the bank account name is authoritative.
7. **Split Rule Statuses (No `Draft` in API), Priority Range (`1–10` vs `1–100`), & Review Step**:
   - API `CreateSplitRuleDto` supports `status: "active" | "paused"` only (no `"draft"` enum exists in the backend) and `priority: 1–100`. PRD requires `1–10`, `Draft` saving before KYC, and an explicit review + activation confirmation step.
   - **Decision**:
     - Do **not** invent a client-tracked `draft` tag or synthetic `Draft` status. Use the API's `paused` status directly (`All / Active / Paused` filter tabs) and document explicitly that the backend has no `draft` status.
     - Constrain priority input/stepper in the UI to `1–10` (default `10`), while displaying any `1–100` priority returned by the API.
     - Implement the mandatory **Review & Confirm Activation** step before submitting `status: "active"`.
     - Before KYC approval, users can create/save rules as `paused`; the `"Activate"` action and `active` status toggle remain **visible and disabled with a clear explanation** ("Complete KYC verification to activate split rules") and a direct link to `/onboarding/kyc` (never hidden).
8. **Percentage Allocation Base & Rounding Rule (PRD vs API Discrepancy)**:
   - PRD FR-15 & §9.2 mandate: *"Percentage rules specify a percentage of the original confirmed salary payment... The percentage calculation base does not reduce after a higher-priority rule executes."*
   - `POST /api/v1/split-runs` OpenAPI description states: *"Percentage rules apply to the current balance."*
   - **Decision**:
     - Frontend money/allocation engine, live preview calculator, rule validation (`sum(percentages) <= 100%`), and unit tests strictly follow the PRD specification (percentages computed against original confirmed salary / user-entered preview baseline).
     - **Rounding rule**: All percentage allocations round **down** (`Math.floor`) to integer kobo (`(originalSalaryKobo * percentageBasisPoints) / 10000` floored), guaranteeing total allocations never exceed available funds; any sub-kobo fractional remainder stays in the salary collection account. Unit-tested in `src/lib/money/`.
     - Every UI preview and `Run Now` review explicitly displays the label: **"Estimated, final amounts calculated by the server"**. Real sandbox `split-runs` behavior will be tested with a KYC-approved test account and recorded here.
9. **Wallet-to-Salary Movement (`Move to Salary Account`)**:
   - Supported by `POST /api/v1/wallets/{id}/move` (`{ amount }` in kobo). No dedicated fee-quote endpoint exists in OpenAPI.
   - **Decision**: Present the multi-step confirmation screen (Source Wallet, Destination Salary Account, Amount, and Fee only if returned by the API — **never display an invented `₦0.00` fee**). Reject amounts `> availableBalance`. Show the button **disabled with explanation** (not hidden) when pre-KYC or `availableBalance <= 0`, and hide/disable only if the API explicitly marks the capability unsupported. Send a per-action `Idempotency-Key` reused across retries of that same move intent.
10. **Receipts, PDF Statements & Charts**:
    - `GET /api/v1/transactions/export` provides CSV export (`up to 5,000 rows`), and `GET /api/v1/transactions/{id}` returns JSON receipt details. There is no server-side PDF binary endpoint.
    - **Decision**:
      - Download CSV via authenticated fetch -> `Blob` -> `URL.createObjectURL` -> programmatic download -> immediate `URL.revokeObjectURL`.
      - Generate **PDF receipts** (for completed transactions) and **PDF statements** client-side using **lazy-loaded `jsPDF`** with an **embedded Unicode font (Noto Sans)** so the `₦` (`U+20A6`) symbol renders cleanly, served through the same `Blob` + revoked object URL lifecycle.
      - Render dashboard cash-flow and partition visualizations with **`Recharts`** paired with an **accessible data-table alternative** toggle for keyboard and screen-reader users.
11. **Schema Leniency & Resend Countdown**:
    - Keep Zod response schemas lenient (`.passthrough()` and optional non-critical fields) so minor backend additions do not crash screens, and log schema validation mismatches cleanly in development/diagnostics.
    - Drive the email verification resend timer strictly from the server's `resendAvailableInSeconds` field.
12. **Navigation Label Unification & Sandbox Test Pay-In**:
    - Standardize top-level navigation on **`Destinations`** (containing `Wallets` and `Beneficiaries` tabs), while using **`Wallet`** and **`Beneficiary`** consistently everywhere inside pages and modals (never `"vault"`).
    - Investigate and verify sandbox KYC approval + `POST /api/v1/salary-account/simulate-credit`: if `PAYMENTS_SIMULATION=true` is enabled in the dev sandbox, expose a clearly labelled **"Sandbox: Simulate salary"** action for verified users to facilitate live demos.

---

## 3. Stack & Architecture Choices

| Choice | Role | Justification & Tradeoff |
|---|---|---|
| **Next.js App Router + TypeScript (strict)** | Framework, SSR/middleware, BFF route handlers | Meets stack requirement; enables `httpOnly` cookie BFF proxy, route-level code splitting, `next/font` (`Inter` only for web UI), and free Vercel deployment. |
| **Tailwind CSS (v4 or v3 with Figma tokens)** | Styling | Exact mapping of `design/tokens.md` colors (with WCAG AA accessible overrides `#1479C8` and `#0A0A0A`), spacing, radii, and gradients. |
| **Radix UI / shadcn-style primitives** | Dialogs, Popovers, Select, Tabs, Progress | Built-in focus trapping, focus restoration, Escape handling, and ARIA roles for WCAG 2.2 AA compliance. |
| **TanStack Query v5** | Server state & caching | Single source of truth for API data; query invalidation on mutations; no duplicated server state in React Context/Zustand. |
| **React Hook Form + Zod** | Forms & validation | Schema-driven validation, `aria-describedby` error wiring, and clean mapping of API `400`/`422` field errors. |
| **`openapi-typescript` + `openapi-fetch`** | Typed API boundary | Generated directly from `docs/openapi.json`; paired with Zod boundary schemas for undocumented response payloads. |
| **`jspdf` + `jspdf-autotable`** | Client PDF receipts & statements | Needed because backend only provides CSV export + JSON transaction details; avoids server headless browser dependencies on Vercel free tier. |
| **Vitest + React Testing Library + MSW v2** | Unit & component integration tests | Fast JS unit tests for integer-kobo money/allocation rules and deterministic UI state tests (loading, empty, error, success). |
| **Playwright + `@axe-core/playwright`** | E2E & WCAG 2.2 AA automation | Verifies end-to-end user journeys and automated accessibility compliance across desktop (`1440px`) and mobile (`360px`). |

---

## 4. Auth, Security, Proxy Hardening & Idempotency

- **Token Storage & Cookie Lifetime**: JWT `accessToken` is NEVER placed in `localStorage`, `sessionStorage`, or client JS state. Next.js auth route handlers (`/api/auth/login`, `/api/auth/set-password`, `/api/auth/logout`, `/api/auth/session`) set an `httpOnly`, `Secure` (in production), `SameSite=Lax`, `Path=/` cookie (`ps_token`). Cookie `maxAge` is derived directly from the JWT `exp` claim (`Math.max(0, exp - Math.floor(Date.now() / 1000))`), ensuring browser cookie expiry matches token lifetime. Admin sessions use a separate isolated cookie (`ps_admin_token`).
- **Hardened BFF Proxy (`/api/proxy/[...path]`)**:
  - **Fixed upstream base URL**: Requests forward ONLY to the server-configured fixed API base URL (`https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1`), never accepting host/protocol overrides from headers or query parameters.
  - **Path traversal protection**: Reject any path segments containing `..`, encoded dots (`%2e`), backslashes, scheme prefixes (`http:`, `//`), null bytes, or non-allowlisted prefixes.
  - **CSRF / Origin check on mutating methods**: On `POST`, `PUT`, `PATCH`, and `DELETE`, verify the `Origin` header (falling back to `Referer` origin if `Origin` is absent) matches the app's own host/allowed origin; reject mismatches with `403`.
  - **Header stripping**: Never forward a client-supplied `Authorization` header upstream; the proxy strips incoming `authorization` and injects `Authorization: Bearer <cookieToken>` server-side.
  - **Logout cookie clearing**: `/api/auth/logout` clears `ps_token` in a `finally` block so the local session is always destroyed even if the upstream `/auth/logout` request fails or times out.
- **Idempotency Keys**: Every money-moving mutation (`POST /wallets/{id}/move`, `POST /split-runs`, `POST /salary-account/simulate-credit`) sends a client-generated UUID `Idempotency-Key` header via the BFF proxy, created once per user confirmation intent and **reused on retry** of that exact operation to prevent duplicate execution.
- **Middleware Route Protection**: `src/middleware.ts` checks cookie presence on protected customer routes (`/dashboard`, `/transactions`, `/destinations`, `/split-rules`, `/split-runs`, `/onboarding`, `/settings`, `/notifications`) and redirects unauthenticated requests to `/login`; similarly protects `/admin/*` (excluding `/admin/login`).
- **Single-Flight `401` Handling**: Because the backend provides no `/auth/refresh` endpoint, all `401` responses route through a single-flight `handleUnauthorized()` coordinator that re-checks `/api/auth/session` once and, if unauthorized, clears the cookie via `/api/auth/logout` once, clears TanStack Query cache, and redirects to `/login?reason=session_expired`.
- **Security Headers & Rendering**: Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, no `dangerouslySetInnerHTML`, masked BVN/NIN/account numbers by default.

---

## 5. "Designed by me" (Screens & States Missing from `/design`)

The following screens, flows, and states are absent from `/design/*.png` and will be designed consistently with `design/tokens.md` and `SCREEN_MAP.md`:
1. **All mobile (`360px`) & tablet (`768px`) responsive layouts** (compact nav drawer, card-stacked transaction/rule/beneficiary tables, responsive charts/KPIs).
2. **Sign Up Step 3 — Set Password & Confirm Password** (requirements checklist, match indicator).
3. **Forgot & Reset Password (`/forgot-password`)** (email request, 6-digit verify, new password + confirm).
4. **KYC Pre-Camera Instructions, Camera Permission Denied, No-Camera Fallback, Upload Validation Errors, & Non-Approved Result States** (`Pending review`, `Action required`, `Rejected`, `Re-verification required`, `Provider unavailable`, invalid/expired code + resend).
5. **Salary Account Provisioning States & Recovery** (`not_issued`, `pending`, `failed`, `actionRequired: "add_bvn_or_nin"` modal/form, Share account modal/sheet).
6. **Expected Salary Date Editor & `"Salary still awaited"` State** (plus short-month day clamping helper).
7. **Pre-KYC Eligibility Gating Banners, Disabled Controls, & Unlock Tooltips/Explanations**.
8. **Wallet "Move to Salary Account" Flow** (amount input, over-balance rejection, confirmation screen with source/destination/amount/fees, double-submit prevention, result state).
9. **Split Rule Creation Step 2 (Review & Explicit Activation Confirmation)**, **Pre-KYC `Paused` Rule Gating (disabled activation with reason)**, **Priority Stepper (`1–10`) & Duplicate-Destination Redirect**, and **Split Rule Detail (`/split-rules/[id]`)**.
10. **Run Now Review Modal, Run Now Result Screen, & Split Execution Detail (`/split-runs/[id]`)** (Manual vs Automatic labels, per-rule `Skipped: Insufficient Funds` breakdown).
11. **Transactions Extended Filters & Statuses** (Date range, Destination filter, PDF export, `Pending` / `Failed` / `Retrying` / `Reversed` badges, expanded Detail drawer with fees/source/failure reason/related rule/provider reference, PDF receipt download).
12. **Notifications Page (`/notifications`) & Mandatory vs Optional Notification Preferences Grouping**.
13. **Reusable `QueryBoundary`, `EmptyState`, `ErrorState` (network vs 4xx vs 5xx), & Skeleton Loaders** across all screens.

---

## 6. Assumptions, Known Limitations & Implementation Plan

### Assumptions
- Naira (`NGN`, integer kobo) is the launch currency for money formatting (`Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' })`), while country metadata from `/kyc/countries` drives dial codes and KYC paths.
- Live backend validation rules match `docs/openapi.json` and our sandbox probes; any newly discovered response shape differences during authenticated testing will be reconciled in `src/lib/api/schemas/` and documented here.
- Liveness capture works on devices with a webcam; in headless Playwright tests or camera-less devices, our camera component provides a clear fallback/mockable media stream path.

### Known Limitations
- **Accessibility Contrast Tuning**: While `design/tokens.md` suggests `#6B7280` for secondary text, `#1479C8` for blue text, and `#DC2626` for red text, automated `axe-core` WCAG 2.2 AA verification showed those values dip slightly below `4.5:1` (`4.21:1–4.49:1`) when rendered on tinted pastel Wallet/KPI surfaces (`#EAFBEF`, `#FDECE8`, `#EAF4FF`). We darkened `text.secondary` to `#4B5563`, `primary.text` to `#0F62A8`, and `status.error` to `#B91C1C` in `tailwind.config.ts` so every surface exceeds `4.5:1`.
- Because the backend provides no refresh token endpoint, expired JWTs require re-authentication (`rememberMe` extends token life to 30 days).
- PDF statements and receipts are generated client-side from API JSON rather than signed server PDFs.
- Backend `POST /split-runs` states percentages apply to current balance, whereas PRD states original salary; client previews follow PRD while surfacing authoritative server results post-run.

### Phased Implementation Plan
1. **Phase 1 — Scaffold, Tokens & Base UI**: Initialize Next.js App Router (TypeScript strict), Tailwind with Figma/WCAG tokens, `next/font` (`Inter`), Radix primitives, `QueryBoundary`, `EmptyState`, `ErrorState`, `StatusBadge`, `CurrencyText`, and security headers. -> *Gate: lint, typecheck.*
2. **Phase 2 — Money Engine & API/Auth Layer**: Generate OpenAPI TS types from `docs/openapi.json`, build `src/lib/money/` + Vitest unit tests (kobo math, rounding, priority ordering, percentage-of-original-salary, insufficient-funds skip, remainder), build Next BFF proxy + `httpOnly` cookie session + middleware + single-flight `401` handler + error normalizer + Zod response schemas. -> *Gate: lint, typecheck, money unit tests.*
3. **Phase 3 — Auth, Onboarding & KYC**: Landing page, Sign In (`ACCOUNT_SETUP_INCOMPLETE` recovery), 3-step Sign Up + Welcome modal, Forgot/Reset Password, Setup Checklist 4-step modal, and full country-derived KYC flow (Profile Basics -> NG BVN/NIN or Intl upload -> Liveness camera + all 7 KYC statuses). -> *Gate: lint, typecheck, MSW auth/KYC component tests.*
4. **Phase 4 — Core Product Screens**:
   - Dashboard (KPIs, masked salary account & details modal, Cash Flow chart, Partition donut, Recent Activity, Wallets, Run Now trigger, expected-date/awaiting-salary banners).
   - Destinations (Wallets list/create/edit/delete/detail/Move to Salary Account; Beneficiaries list/create with live NUBAN lookup/edit/delete/detail with masked account reveal).
   - Split Rules & Run Now (Rules list with All/Active/Paused/Draft, priority stepper, 1-rule-per-destination enforcement, live allocation preview, Review & Activate step, Rule detail, Run Now review/result, Split Runs history & breakdown).
   - Transactions, Receipts & Statements (URL-synced filters, mobile card layout, Detail drawer, CSV export + PDF receipt/statement blobs).
   - Settings & Notifications (profile edit, KYC status, salary account & `add_bvn_or_nin`, expected salary date, notification preferences, change password, notifications view).
   -> *Gate: lint, typecheck, MSW screen tests.*
5. **Phase 5 — Admin Stretch (if core is green)** + **Playwright E2E, Axe Accessibility & Responsive Pass** (`360px`, `768px`, `1024px`, `1440px`) + **Deliverables (`README.md`, `TOOLS.md`, `DEMO_SCRIPT.md`, Vercel config, update `DECISIONS.md`)**. -> *Gate: full lint, typecheck, Vitest, Playwright + axe pass.*


---

## 7. Typography Fix & 1440px Audit (`Inter` Only)

### Font Consolidation & Token Scale
- **Single Web Font (`Inter`)**: Removed `DM_Sans`, `font-display`, and `font-mono` across the web UI. `src/app/layout.tsx` loads `Inter` once via `next/font/google` (`subsets: ["latin"]`, `display: "swap"`, `weight: ["400", "500", "600"]`, variable `--font-inter`). `tailwind.config.ts` sets `theme.fontFamily.sans` to `["var(--font-inter)", "system-ui", "sans-serif"]`, and `src/app/globals.css` applies `var(--font-inter), system-ui, sans-serif` to `html, body, button, input, select, textarea` so browser defaults never bleed through.
- **PDF Font Isolation**: `public/fonts/NotoSans-Regular.ttf` remains isolated inside `src/lib/export/statements.ts` (`jsPDF`) for `₦` glyph rendering and is not loaded into any web UI page.
- **Strict Type Scale (`tailwind.config.ts`)**: Replaced default `theme.fontSize` with `design/tokens.md` semantic tokens (`hero-lg` `64px/600`, `hero` `56px/600`, `kpi` `30px/600`, `page-title` `24px/500`, `modal-title` `20px/500`, `body-lg` `16px/400`, `card-title` `14px/500`, `body` `14px/400`, `button` `14px/500`, `button-sm` `12px/500`, `label` `12px/500`, `table-header` `12px/500`, `table-cell` `12px/400`, `badge` `12px/500`, `caption` `12px/400`), keeping readable content at `>= 12px` and preserving WCAG 2.2 AA color overrides (`#4B5563`, `#0F62A8`, `#B91C1C`). Configured `extendTailwindMerge` in `src/lib/utils/cn.ts` so `tailwind-merge` recognizes these `text-*` tokens as `font-size` utilities rather than stripping preceding `text-*` colors (such as `text-primary-foreground` on primary buttons). Numeric figures use `Inter` with `tabular-nums` instead of `font-mono`.

### Elements Fixed After 1440px Frame Review
- **Dashboard (`/dashboard`)**:
  - Greeting (`<h1>`, e.g. `"Good Afternoon, Paul!"`): changed from `font-display text-2xl font-semibold sm:text-3xl` (`30px / 600`) to `text-page-title` (`24px / 500`) so it matches Figma and remains distinct from KPI values.
  - KPI card values (`Salary Account Balance`, `Split Allocation`, `Total in Wallets`, `Expected Next Salary & Split`): standardized from `font-display text-2xl font-semibold` (`24px`) to `text-kpi tabular-nums` (`30px / 600`, matching `28–32px semibold`).
  - Card labels & helper subtext: standardized from `text-xs font-medium` / `text-xs` to `text-label` (`12px / 500`) and `text-caption` (`12px / 400`).
  - Masked salary account number: switched from `font-mono` to `Inter` with `tabular-nums`.
  - Cash-flow chart axis ticks (`cash-flow-chart.tsx`): raised from `fontSize: 11` (`#6B7280`) to `fontSize: 12` (`#4B5563`) with `var(--font-inter)`.
  - Partition donut center readout (`salary-partition-donut.tsx`): switched from `font-display text-lg font-semibold` and `text-[11px]` label to `text-modal-title font-semibold tabular-nums` and `text-caption` (`12px`).
  - Header notification unread count badge (`app-shell.tsx`): raised from `text-[10px]` to `text-badge` (`12px / 500`).
- **Split Rules (`/split-rules`, `/split-rules/[id]`, `/split-runs/[id]`, `SplitRuleModal`, `RunNowModal`)**:
  - Page titles: changed from `font-display text-2xl font-semibold` (`24px / 600`) to `text-page-title` (`24px / 500`).
  - Monthly baseline / estimated allocated / remainder KPIs & split-run summary totals: increased from `font-display text-2xl` (`24px`) to `text-kpi tabular-nums` (`30px / 600`).
  - `"Next Expected Split Date"` date readout and helper line: changed from `text-lg` + `text-[11px]` to `text-modal-title font-semibold` + `text-caption` (`12px`).
  - Table headers/cells & modal option sub-copy (`"Internal goal-based savings"`, `"External bank transfer"`, `"Estimated, final amounts calculated by the server"`): raised `text-[11px]` to `text-caption` (`12px`) and applied `text-table-header` (`12px / 500`) / `text-table-cell` (`12px / 400`).
- **Destinations (`/destinations`, `/destinations/wallets/[id]`, `/destinations/beneficiaries/[id]`)**:
  - Page titles (`Destinations`, Wallet detail name, Beneficiary detail name): changed from `font-display text-2xl font-semibold` (`24px / 600`) to `text-page-title` (`24px / 500`).
  - Wallet card titles (`Emergency Buffer`, etc.) & balances: standardized to `text-card-title font-semibold` (`14px`) + `text-body-lg font-semibold tabular-nums` (`16px`).
  - Wallet detail KPI cards (`Available Balance`, `Total Allocated`, `Total Moved Back`): increased from `font-display text-2xl` (`24px`) to `text-kpi tabular-nums` (`30px / 600`).
  - Masked/revealed Beneficiary account numbers & table category pills (`text-[11px]`): replaced `font-mono` with `tabular-nums` (`Inter`) and raised pills/helper captions (`"Target is informational only..."`) to `text-badge` / `text-caption` (`12px`).
- **Transactions (`/transactions`, `TransactionDetailModal`)**:
  - Page title: changed from `font-display text-2xl font-semibold` (`24px / 600`) to `text-page-title` (`24px / 500`).
  - Table text, filter controls, category pills (`text-[11px]`), and transaction references (`font-mono`): standardized to `text-table-header` / `text-table-cell` / `text-badge` (`12px` min) with `tabular-nums`.
  - Receipt/detail hero amount: changed from `font-display text-3xl font-semibold` to `text-kpi tabular-nums` (`30px / 600`).
- **KYC (`/onboarding/kyc`)**:
  - Page title (`Complete KYC`): changed from `font-display text-2xl font-semibold` (`24px / 600`) to `text-page-title` (`24px / 500`).
  - Step section headings (`Profile Basics`, `Nigeria Identity Verification`, `International Identity Verification`, `Biometric Liveness Verification`): changed from `font-display text-xl font-semibold` (`20px / 600`) to `text-modal-title font-semibold` (`20px / 500` in card headers / `text-card-title`), stepper labels (`text-sm font-medium`) to `text-card-title` (`14px / 500`), form labels (`text-xs font-medium`) to `text-label` (`12px / 500`), and masked ID on file (`font-mono`) to `tabular-nums`.


---

## 8. Visual Fidelity Pass — Side-by-Side Frame Comparison & Fixes

After capturing Playwright screenshots (`1440x900` and `360x800`) of all built screens and comparing them side by side with `/design/*.png`, `design/assets/logo.svg`, and `design/tokens.md`, the following visual differences were identified and resolved:

### Differences Identified & Fixed
1. **Header Brand Mark & Centered Navigation (`AppShell`, `PaySplitLogo`, `LandingPage`)**:
   - **Found**: `PaySplitLogo` used a generic square blue SVG placeholder (`z` slash icon) instead of `design/assets/logo.svg`, and desktop nav tabs (`Dashboard`, `Transactions`, `Destinations`, `Split Rules`) were left-aligned beside the brand mark instead of centered between the logo and right action icons as seen in `design/Navigation.png`. Right-side action controls (`Search`, `Notifications`, account button) were slightly smaller (`h-9`) with `rounded-pill` account button instead of `h-10 rounded-control` (`design/Navigation.png`).
   - **Fixed**: Copied `design/assets/logo.svg` to `public/logo.svg` and updated `PaySplitLogo` to render the exact `30x30` SVG logo. Converted both app and landing headers inside `max-w-container` (`1200px` centered) to `md:grid md:grid-cols-[1fr_auto_1fr]` so nav links sit centered at `1440px`. Matched `h-10` right action buttons and flush `h-0.5 bg-primary` active tab underline.
2. **Dashboard Hero, Notification Card & Run Now Gating (`/dashboard`)**:
   - **Found**: The dark hero banner was constrained inside `max-w-container` with rounded corners (`rounded-card`), the center notification card disappeared entirely when there were no notifications, and `Run Now` used native HTML `disabled` (making keyboard focus impossible for discovering the unlock reason). Additionally, the first KPI card (`Salary Account Balance`) used blue tint instead of white (`design/dashboard.png`), the Dashboard `Wallets` panel rows lacked Figma's pastel accent backgrounds and colored icon badges, and Cash Flow Y-axis labels slightly clipped `"₦600,000"` on the left edge.
   - **Fixed**: Rendered the Dashboard dark hero full-bleed across `100%` viewport width with square corners (`rounded-none`), flush under the sticky header. Always render the centered translucent notification card in the hero showing the latest API notification or `"No notifications yet..."` when empty. Switched `Run Now` (on both Dashboard and Split Rules) to `aria-disabled={!canRunNow}` with `aria-describedby` pointing to a readable accessible reason string. Styled `Salary Account Balance` card white with inline eye toggle next to the balance, added pastel card tints + colored square icon badges to Dashboard Wallet rows, and widened the Cash Flow `YAxis` (`width={72}`) with compact `₦k` labels.
3. **Landing Page First-Viewport Layout & Store Badges (`/`)**:
   - **Found**: The hero `<h1>` at `64px` (`lg:text-hero-lg`) pushed above-the-fold height down and omitted the header links and App Store / Google Play badges shown in `design/Landing Page.png`.
   - **Fixed**: Scaled the `<h1>` headline cleanly (`text-page-title font-semibold sm:text-hero`) inside a `lg:min-h-[calc(100vh-4rem)]` hero with centered navigation links (`How it works`, `Features`, `Security`), keeping both primary CTAs (`Get Started`, `Sign in to Dashboard`) and non-interactive `"Coming soon"` App Store / Google Play badges (rendered as static `<div>` badges rather than dead links) completely visible above `900px` in the initial `1440x900` viewport.
4. **Page Heading & Breadcrumb Order (All 10 App Screens)**:
   - **Found**: On `/destinations`, `/destinations/wallets/[id]`, `/destinations/beneficiaries/[id]`, `/split-rules`, `/split-rules/[id]`, `/split-runs/[id]`, `/transactions`, `/onboarding/kyc`, `/settings`, and `/notifications`, `<nav aria-label="Breadcrumb">` appeared ABOVE `<h1>`, reversing Figma (`Destinations.png`, `Split Rules.png`, `Transactions.png`, `KYC.png`).
   - **Fixed**: Reordered every page header so `<h1>` renders first, followed beneath by `<nav aria-label="Breadcrumb">` in both DOM and visual order.
5. **Destinations & Transactions Details**:
   - **Found**: Top Wallet cards on `/destinations` lacked Figma's colored square icon badge next to the wallet name/category (`design/Destinations.png`), and the 2-input date range on `/transactions` crowded the right edge of its 5-column filter bar at `1440px`.
   - **Fixed**: Added colored icon squares to `/destinations` Wallet cards and expanded the Transactions filter bar to `lg:grid-cols-6` with `lg:col-span-2` on the date pair so inputs stay cleanly within bounds. Also expanded `extractItems` in `src/lib/api/hooks.ts` to unwrap `notifications` and `runs` arrays.

### Intentional Differences Retained (PRD / API / Accessibility Wins)
- **Navigation Label (`Destinations`)**: Standardized on `Destinations` across all app screens rather than mixing `Destination`, `My Wallet`, and `Vaults` from different Figma frames; routes/copy use PRD terminology (`Wallets`, `Beneficiaries`).
- **Accessible Color Overrides (`tailwind.config.ts`)**: Retained `#0F62A8` (blue text/links), `#4B5563` (secondary text/chart ticks), `#B91C1C` (error text), and `#0A0A0A` on `#33A7F5` buttons so every screen achieves WCAG 2.2 AA `>= 4.5:1` contrast (Figma's white-on-`#33A7F5` is `2.62:1`).
- **Landing Store Badges & Anchors**: App Store / Google Play badges are labelled `"Coming soon"` (`<div>`) and hero nav links target real anchored sections (`#how-it-works`, `#features`, `#security`) instead of dead mockup links.
- **PRD Functional Differences**: Retained non-interactive `<ProgressBar>` instead of slider thumbs on Wallet target progress, kept `Priority` + `Status` columns and server-backed `All / Active / Paused` filters on Split Rules, kept 2-step Split Rule review/activation, masked Beneficiary account numbers by default with reveal toggle, and added `PDF` + status/date filters + extended statuses (`Pending`, `Retrying`, `Failed`, `Reversed`) on Transactions.


---

## 9. Landing Page Pixel-Level Pass (`/` vs `design/landing-page.png`)

1. **Full-Bleed Hero & Radial Glow**: Replaced the earlier gradient + inline SaaS mock card + CTA block with the exact `design/landing-page.png` composition on `"/"`: full-bleed `#010203` background with the sampled bottom-left blue radial glow (`radial-gradient(62% 72% at 14% 92%, #0F2D42 0%, #091E2C 34%, #03070B 68%, #010203 100%)`), removing the pill badge, body paragraph, dual CTA buttons, four feature bullets, custom salary-split preview card, and any hardcoded user name from the public DOM.
2. **Header Navigation & In-Page Anchors**: Header renders `design/assets/logo.svg` (`public/logo.svg`, `30x30`) + `"Paysplit"` in `Inter` regular (`400`), centered links (`About PaySplit`, `Blog`, `Contact`), and right-aligned `Login ->` (`/login`) + `Get Started ->` (`/signup`) with no bottom border. Because dedicated `/about`, `/blog`, and `/contact` routes do not exist in the app, those three header links target real below-the-fold anchored sections (`#about-paysplit`, `#blog`, `#contact`) so there are zero dead links or `404`s.
3. **Headline Typography & Store Badges**: `<h1>` renders `"We automate salary partitions that ignite financial clarity."` in `Inter` regular (`!font-normal` overriding the scale token default weight cleanly to computed `400`), white, tight tracking/line-height (`text-hero-lg` `64px / 1.08` at `1440px`, `max-w-[495px]` wrapping into 4 lines), left-aligned and vertically centered beside the laptop mockup. Beneath it are only the App Store and Google Play badges, styled to match the frame as non-interactive `<div>` elements labelled `"Coming soon"` (`App Store` / `Google play`) with accessible `aria-label` attributes (`>= 12px`, `>= 4.5:1` contrast) instead of dead links. Added `whitespace-nowrap` on header nav links and buttons so `768px` and `360px` never wrap button or link labels onto two lines.
4. **Optimized Laptop Mockup & Responsive Layouts (`1440x900`, `768x1024`, `360x800`)**: Uses `design/assets/hero-laptop.png` (`public/images/hero-laptop.png`, `2720x1602`) via Next `<Image priority sizes="...">` with descriptive alt text (`"Preview of the PaySplit dashboard showing salary collection balance, split allocation rules, and goal wallets"`). Positioned at `1440px` to bleed cleanly off the right and bottom edges; at `768px` stacks vertically with the headline/badges above and shrunk mockup below; at `360px` stacks headline, badges, and laptop cropped cleanly to the right edge with zero horizontal overflow.
5. **Contrast Exception**: Retained accessible `#0A0A0A` dark label on `#33A7F5` (`tokens.md` `on-primary`) for the `Get Started` button rather than white-on-`#33A7F5` (`2.62:1`) so all text on `"/"` maintains `>= 4.5:1` WCAG 2.2 AA contrast.

---

## 10. Landing Page Spacing Fix & Pixel Diff Report (`1440x900`)

### Typography (`Arimo` on Landing Headline)
- Loaded `Arimo` (`weight: "400"`, `subsets: ["latin"]`, `display: "swap"`) once via `next/font/google` (`--font-arimo`) in `src/app/layout.tsx` and applied `.landing-headline` ONLY to the landing page hero `<h1>` (`src/app/globals.css`, `src/app/page.tsx`). Reason: the design uses it for the landing headline and it is free on Google Fonts.
- `Inter` remains the sole font for every other element across the landing page and application UI (`NotoSans-Regular.ttf` remains isolated inside client PDF export).

### Pixel Diff Summary (`1440x900` vs resized `design/landing-page.png`)
1. **Hero Height & Bottom Blend**: Set desktop hero (`>= 1024px`) to `lg:h-[100svh] lg:min-h-[640px] lg:max-h-[1000px] lg:overflow-hidden` (`heroRect = 0,0 1440x900`), placing `About PaySplit`, `Blog`, and `Contact` immediately below the fold behind a smooth `h-12` (`#05080D` to transparent) bottom seam blend.
2. **Container Left Edge (`48px`)**: `lg:px-12` aligns logo (`x=48px`), headline (`x=48px`), and badges (`x=48px`). In `design/landing-page.png` the left margin sits ~`5px` farther right (~`53px`), which accounts for the slight horizontal offset below while honoring the explicit `48px` shared left-edge requirement.
3. **Headline (`"We automate salary partitions that ignite financial clarity."`)**: Styled with `clamp(2.125rem, 4.03vw, 3.75rem)` (`58.03px` at `1440px`), `line-height: 1.05` (`60.93px`), `letter-spacing: 0`, weight `400`, inside `lg:w-[32%] lg:max-w-[460px]` at `lg:top-[20.3%]`, producing the exact 4-line wrap (`We automate` / `salary partitions` / `that ignite` / `financial clarity.`). Measured glyph bounds: actual `x=48..451, y=269..503` vs reference `x=57..543, y=271..515` (`2px` top offset; `12px` tighter bottom line spacing than Figma's `~64px` pitch).
4. **Store Badges (`175x56px`, `12px` gap)**: Non-interactive `"Coming soon"` badges sit `mt-8` (`32px`) below the headline (`badgesRect.top = 534.89px`); measured badge content sits at `y=548..578` vs reference `y=550..580` (`2px` vertical delta).
5. **Laptop Mockup (`public/images/hero-laptop.png`)**: Anchored `lg:bottom-0 lg:right-0 lg:h-[89.5%]` so the concrete base and ledge reach both edges without bottom cropping; measured screen/bezel bounds sit at `x=610..1263, topY=279` vs reference `x=615..1264, topY=284` (`5px` left, `1px` right, `5px` top — all within `5px`).
6. **Multi-Viewport Scaling**: Verified `overflowX: 0` across `1440x900` (`hero=900px`, `h1=58.03px`), `1280x800` (`hero=800px`, `h1=51.58px`), `1920x1080` (`hero=1000px`, `h1=60px`, `logo.x=h1.x=288px`), `768x1024`, and `360x800`.

---

## 11. Dashboard Fidelity Pass (`/dashboard` vs `dashboard-empty-desktop.png` & `dashboard-populated-desktop.png`)

1. **Hero Geometry, Background, & Greeting Font**:
   - Matched desktop hero height to `lg:h-[341px]` (vs frame `341px`, `1.9x` taller than the previous compact hero), square full-bleed edges (`rounded-none`), bottom-left greeting + date (`lg:bottom-[22px] lg:left-9`), and bottom-right action row (`Export`, `Create Wallet`, `Run Now` at `lg:bottom-[14px] lg:right-9`). `Run Now` remains `aria-disabled="true"` with `aria-describedby="dashboard-run-now-reason"` when KYC/balance/rules prerequisites are unmet.
   - `design/assets/hero-bg.webp` was not present in the workspace, so the hero retains `.hero-gradient` paired with a subtle radial glow overlay.
   - `design/tokens.md` specifies `Arimo` solely for the landing hero headline and `Inter` for all other screens/elements; therefore the `/dashboard` hero greeting remains `Inter` (`text-page-title`, `24px`, weight `500`), matching the app's heading scale and existing typography audit.
2. **Centered Notification Card**:
   - Sized to match the tall docked card (`lg:w-[328px] lg:h-[250px]`, bottom-anchored flush at hero bottom, `top=156px` vs frame `~155px`) with bell icon + `Notification`, accessible `View >` link, centered API notice text (short `"No notifications yet. Salary credits and split updates appear here."` empty copy), and bottom carousel dots shown only when more than one notification is returned.
3. **Single Unified Onboarding Banner**:
   - Replaced the two separate `/dashboard` banners (`KycStatusBanner` + `Setup` banner) with one `Complete Onboarding` card inside the white outer frame (`top=426..551` vs frame `424..556`) featuring the square icon tile, accessible `#0F62A8` `Complete Onboarding` title, live KYC status chip (`Pending review` is never marked `Approved`), explicit lock summary (rule activation, Run Now, Beneficiary payouts, Wallet-to-salary moves), and a single `Complete Onboarding` button opening `SetupChecklistModal`. Hidden when KYC is approved and income setup is saved.
4. **KPI Row & Two-Decimal Currency Formatting**:
   - Rendered `Salary Account Balance` directly on the page background (no card chrome) with eye reveal toggle, masked account line (`"Not issued yet"` when absent), and `View Account Details` trigger; rendered `Split Allocation`, `Total in Wallets`, and `Expected Next Split Run` as `kpi-tint` gradient cards (`184px` height vs frame `188px`, chevrons linking to rules/wallets/settings). All `/dashboard` monetary values format with two decimals (`₦0.00`, `₦850,000.00`, `₦612,500.00`, etc.) via `formatNgn(..., { forceDecimals: true })`.
5. **Single Lower Rounded Panel, Diverging Cash Flow Chart, & Partition Donut**:
   - Confirmed the frame wraps Chart, Salary Partition, Recent Activity, and Wallets inside one large white rounded bordered panel (`max-w-[1400px]`, `left=20..1420px`, `lg:grid-cols-[minmax(0,1fr)_420px]`).
   - Updated `CashFlowChart` (`src/components/dashboard/cash-flow-chart.tsx`) with dashed `₦0` reference line, upward light-blue Wallet bars, downward black Beneficiary bars, symmetric auto-scaled Y-axis ticks (`[-65k..+65k]` flat baseline when empty so `₦1..₦4` ticks never render), initial `tooltipVisibleOnLoad === false` with accessible hover-only custom tooltip (`#0F62A8` Wallets label on white), Table toggle, and range select.
   - Updated `SalaryPartitionDonut` (`src/components/dashboard/salary-partition-donut.tsx`) with Black (`Beneficiaries`), Gray (`Remaining`), Blue (`Wallets`) arcs + dashed inner ring, non-overlapping centered label, and two clickable bottom stat rows with vertical color bar and chevron.
6. **Recent Activity Table & Wallets**:
   - Kept table headers (`Destination / Rule`, `Category`, `Date`, `Status`, `Amount`) visible even when empty, renamed tabs to `All Transactions`, `Wallets`, and `Beneficiaries`, and kept `"No Wallets yet"` copy on empty Wallets to match PRD terminology and existing tests. Anchored `<th className="relative">` inside `overflow-x-auto` with `overflow-x-clip` on the page container so `360x800` reports `overflowX: 0`.
7. **Remaining Differences at `1440x900` vs Frames**:
   - Untouched `AppShell` header uses `max-w-container` (`1200px`) while `/dashboard` content uses `max-w-[1400px]` (`x=20..1420`) to match the dashboard frames.
   - Added the visible `#dashboard-run-now-reason` line beneath the hero buttons and kept `#0F62A8` / `#0A0A0A` WCAG 2.2 AA contrast overrides on buttons, links, tooltips, and status chips.
   - Empty KPI row top sits at `595px` (frame `596px`, `1px` diff); populated lower panel starts at `630px` (frame `632px`, `2px` diff); chart/donut row height (`h-[308px]` chart / `h-[252px]` donut) places row 2 cleanly within `~5–8px` vertically; responsive viewports `1280x800`, `1024x768`, `768x1024`, and `360x800` all verified at `overflowX: 0`.

---

## 12. App-Wide Loading Feedback Pass

1. **Top Route Progress Bar (`3px`) & Navigation Transitions**:
   - Added `NavigationFeedbackProvider` (`src/context/navigation-feedback-context.tsx`) mounted globally inside `src/components/providers.tsx`. Captures internal link clicks and explicit `startNavigation(...)` redirects, integrates with `useTransition` in `AppShell` (`src/components/layout/app-shell.tsx`) so clicked nav links immediately receive active/pending visual state (`aria-busy="true"`, underline preview, subtle spinner), waits `150ms` before showing the `3px` progress bar (`#33A7F5` fill over `#1E293B` track; contrast `5.68:1 >= 3:1` bar-to-track and `14.6:1` track-to-white) to prevent flicker on fast navigations, and clears on `usePathname`/`useSearchParams` settlement.
2. **Route-Level `loading.tsx` Skeletons & `<Suspense>`**:
   - Added layout-matched, zero-CLS `loading.tsx` files with `role="status"` and `aria-busy="true"` for `/` (dark `.landing-hero-bg` splash to prevent white flash), `(auth)` (dark `hero-gradient` `AuthShell` card), `(app)` group fallback, `/dashboard`, `/destinations`, `/destinations/wallets/[id]`, `/destinations/beneficiaries/[id]`, `/split-rules`, `/split-rules/[id]`, `/split-runs/[id]`, `/transactions`, `/settings`, `/notifications`, and `/onboarding/kyc`. Wrapped independent dashboard widgets (`CashFlowChart`, `SalaryPartitionDonut`) in `<React.Suspense>` so the hero and shell paint immediately.
3. **Reusable Pending-Aware `<Button>`**:
   - Extended `Button` (`src/components/ui/button.tsx`) with `loadingText`, automatic inline `<Loader2>` spinner (`motion-reduce:animate-none`), `aria-busy="true"`, and `disabled` across auth submits, OTP verification, KYC steps, wallet/beneficiary modals, split rule actions, Run Now confirm, Move to Salary Account, settings saves, CSV/PDF exports, and receipt downloads.
4. **Slow Requests (5s Notice) & Client Timeout (30s)**:
   - Added `fetchWithTimeout` with a default `30,000 ms` `AbortController` timeout to `src/lib/api/client.ts` (mapped to `REQUEST_TIMEOUT` / `"Request timed out"` in `src/lib/api/error-normalizer.ts` with Retry via `ErrorState`), and wired `useSlowLoading(5000)` / `SlowLoadingSlot` across `CardSkeleton`, `QueryBoundary`, dashboard sections, and auth forms to render `"Still working, this is taking longer than usual"` cleanly after 5 seconds.
5. **Accessibility & Reduced Motion**:
   - Exposed a single polite `role="status"` live region inside `NavigationFeedbackProvider` announcing `"Loading <page name>"` and `"Loaded <page name>"`, preserved `aria-busy="true"` on loading containers, and paired `prefers-reduced-motion` static fallbacks (`motion-reduce:transition-none`, `motion-reduce:animate-none`) on progress bar and spinners.

---

## 13. Data & Logic Fixes (Salary Baseline, Onboarding Banner, Accent Colors, Modal UX)

### Root Cause Reproduction — Fake Salary Numbers (`₦850,000` / `₦750,000`)
Reproduced against the live backend (`https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1`) with a brand-new `not_started` account (`income = null`, `balance = 0`):
- Live `GET /setup/income` returned `{"income":null}` and live `GET /dashboard/summary` returned `{"income":null,"partition":{"baselineSalary":null,"toWallets":0,"toBeneficiaries":0,"remaining":0}}`, `splitAllocation.amount = 0`.
- `src/app/(app)/split-rules/page.tsx:175` unconditionally coerced `0 || 85000000`, displaying a hardcoded `₦850,000` Monthly Salary Baseline and deriving a fake `₦750,000` remainder when a `₦100,000` rule existed.
- `SplitRuleModal` initialized `previewSalaryInput` to `"850000"`, `SalaryAccountModal` initialized `simAmount` to `"850000"`, and `SetupChecklistModal` used `placeholder="850000"`.
- `/dashboard` previously read `summaryIncome.monthlyAmount` into `salaryReceivedKobo` and disagreed with `/split-rules` on `paydayDay` lookup order.

### Live API Contract Findings & Fixes
1. **Single Boundary Unwrap for `/setup/income`**:
   - Live API wraps income in `{"income": null}` or `{"income": {"employerName": "...", "monthlyAmount": 20000000, "currency": "NGN", "paydayDay": 25, "nextPayday": "..."}}`.
   - Unwrapped once in `SetupIncomeResponseSchema` (`src/lib/api/schemas/common.ts`), keeping `null` strictly `null` into the UI.
2. **Unified Baseline & Schedule Selector (`src/lib/hooks/use-salary-baseline.ts`)**:
   - `computeSalaryBaseline` and `resolveNextExpectedSplitDate` serve `/dashboard`, `/split-rules`, and `SplitRuleModal` from one truth priority: `(1) confirmed salary from API -> (2) expected monthly salary from /setup/income -> (3) null`.
   - When `null`: renders `"Not set"` + `"Set expected salary"` link with zero percentages and zero remainder; `SplitRuleModal` provides an empty `"Preview with an amount"` input labeled preview-only.
   - When `"expected"`: labels values explicitly as `"Expected monthly salary (from your setup)"` and `"Projected remainder (not real funds)"` without green `text-status-success` styling; `"Salary received"` and green confirmed styling stay reserved for `"confirmed"` API values.
   - Dashboard `Split Allocation` card separates `"Configured per cycle"` from `"Allocated this cycle (confirmed)"` (which remains `₦0.00` until a split run succeeds).
3. **Onboarding Banner Driven by `/setup/progress` (`setupChecklist`)**:
   - Live `GET /setup/progress` returns `onboarding.setupChecklist` (`salaryDateSet`, `hasWallet`, `hasBeneficiary`, `hasSplitRule`, `completed`).
   - Pre-KYC states preserve `not_started` (`Start KYC`), `in_progress` (`Resume KYC`), `pending_review`, `action_required`, `rejected`, and `re_verification_required`.
   - Post-KYC incomplete renders `"Finish setting up your salary splits (n of 4 steps done)"` with `"Continue setup"` opening `SetupChecklistModal` directly at the first unfinished step (`income -> wallet -> beneficiary -> rule`), omitting pre-KYC verify copy and `"Approved"` badge clutter; when `kycOk && completed`, renders `null` with zero reserved spacing.
4. **Live `GET /wallets/accent-colors` Payload & Modal Controls**:
   - Observed live response: `[{"key":"green","hex":"#22A447"},{"key":"orange","hex":"#F5582A"},{"key":"purple","hex":"#8B3DF5"},{"key":"blue","hex":"#4BA3F2"},{"key":"red","hex":"#E5484D"},{"key":"yellow","hex":"#F5B82A"},{"key":"teal","hex":"#14B8A6"},{"key":"pink","hex":"#EC4899"}]`.
   - Because live objects omit `label`/`name`, previous code `(item.label ?? item.name ?? "Blue")` labeled all 8 options `"Blue"`. `AccentColorOptionSchema` now derives unique readable names from `key` (`Green`, `Orange`, etc.) alongside the color swatch (`style={{ backgroundColor: color.hex }}`) and checkmark, removes the hardcoded color fallback list, and opens `<SelectContent side="bottom">` within dialog bounds (`--radix-select-content-available-height`).
   - Removed silent `categories[0]!.id` / `"green"` defaults (`"Select category"` / `"Select color"` required), added grouped Naira formatting (`1,000,000`) with `₦` prefix and `<= 0` rejection, and consolidated modal actions into a default-checked `"Create a split rule for this next"` checkbox above one full-width non-wrapping `"Save Wallet"` / `"Save Beneficiary"` button.

---

## 14. Onboarding Flow Fidelity Pass (`kyc-approved-modal` & `setup-*`)

### Visual Assets & Approximations
1. **Sunburst (`design/assets/sunburst.svg` -> `public/images/sunburst.svg`)**:
   - `design/assets/sunburst.svg` is a single `180x118` diagonal `#DFDFDF` ray wedge (`fill-opacity="0.42"`). Because rotating 12 copies in SVG clipped along the outer `180x118` arc edge inside the `436px` modal, we replicated the `#DFDFDF` radial starburst cleanly via CSS `repeating-conic-gradient` + radial alpha mask (`.kyc-sunburst`) so rays extend evenly across the upper modal area before fading to white.
2. **Modal Header Wave (`design/assets/modal-header-wave.svg` missing)**:
   - `design/assets/modal-header-wave.svg` is not present in the repository (`design/assets/` contains `hero-laptop.png`, `logo.svg`, and `sunburst.svg` only). Approximated the soft layered top grey ribbon texture using `.modal-header-wave` CSS linear gradient paired with subtle `#D9DEE5` / `#E4E7EC` inline wave curves in `SetupChecklistModal`.

### KYC Approval Modal (`src/app/(app)/onboarding/kyc/page.tsx`)
- Replaced the old left-aligned `X`/small-green-check dialog with the design composition: centered `.kyc-sunburst`, `112px` navy-to-sky gradient check circle (`.kyc-check-circle`), centered `"Identity Approved"` title, method-specific message (`"Your BVN/NIN and liveness check have been authenticated by the provider."` derived from the API response), no close `X` button, and a full-width primary CTA driven by `GET /setup/progress` (`"Continue to Setup Checklist"` -> `/dashboard?setup=1` if setup is incomplete; `"Continue to Dashboard"` -> `/dashboard` if complete).
- Gated strictly on `isKycApproved(resultModal.status)`; `pending_review` renders a dedicated `"Verification Under Review"` dialog without sunburst or approval state.

### Setup Checklist Modal (`src/components/onboarding/setup-checklist-modal.tsx`) & Remaining Diffs vs Figma Frames
1. **Step Count & Copy Fixes Over Figma Frame Typos**:
   - Subtitle uses `"Complete 4 steps to activate automated salary distribution"` instead of the frame's `"Complete 5 steps..."`.
   - Step 2 subtitle uses `"Savings Pocket"` instead of `"Savings Vault"` (per PRD `"Wallet"` terminology).
   - Step 4 button uses `"Complete Setup & Launch Dashboard"` instead of `"Complete Setup & Lunch Dashboard"` and Method uses `"Fixed amount (₦)"` / `"Percentage (%)"`.
   - Zero pre-filled sample values: replaced `"Talent Nation"`, `"₦850,000"`, `"28th"`, `"Emergency"`, and `"Green"` with clean example placeholders (`"e.g., Acme Ltd"`, `"₦ e.g., 250,000"`, `"Select payday"`, `"Select category"`, `"Select color"`), keeping monetary values solely from user input and API state.
2. **Added Navigation & Safeguards (`"Skip for now"`, Close Button, Step Focus, Missing Destination Guard)**:
   - Added a crisp top-right Close (`X`) button (`>= 24x24px`) and `"Skip for now"` links on steps 2–4 so users can pause setup cleanly without losing saved progress; `Escape` and `X` close return focus and leave the `/dashboard` banner at `"Finish setting up your salary splits (n of 4 steps done)"`. Reopening or clicking `"Continue to Setup Checklist"` resumes at `firstUnfinishedStep`.
   - Stepper tiles attach `aria-current="step"` and completed badge checkmarks + `sr-only` `"(Completed)"` text (never color alone). Focus moves programmatically to each step heading (`tabIndex={-1}`) on open and step transitions.
   - Step 4 shows `"Create a wallet or beneficiary first"` with a `"Go Back"` action when destinations were skipped, explains paused status pre-KYC, and shows a compact `"Review & Activation"` box post-KYC.
3. **WCAG 2.2 AA Contrast Override**:
   - Retained `text-primary-foreground` (`#0A0A0A`) on `#33A7F5` primary CTA buttons (`>= 7.9:1` contrast) and `#0F62A8` / `#4B5563` for active icons/muted labels instead of white-on-`#33A7F5` (`2.62:1`) shown in raw Figma exports.

---

## 15. Transaction Object Schema, Notifications, Auto-Split Threshold & Error Boundaries

### Real API Shapes Observed After Salary Credit Simulation
1. **Transactions (`GET /transactions`, `GET /transactions/{id}`)**:
   - Returns `{ data: [...], pagination: { total, page, limit, pages } }`.
   - `destination` is a structured object `{ type: "salary_account" | "wallet" | "beneficiary", id: string | null, name: string }`, not a plain string. Rendering `tx.destination` directly in JSX caused React error `"Objects are not valid as a React child"`.
   - `category` is nullable (`{ id, name, slug? } | null`), and top-level fields include `title`, `direction`, `fee`, `currency`, and `completedAt`.
   - Observed values recorded from live API & OpenAPI:
     - `type`: `salary_credit` (observed live), `salary`, `wallet_allocation`, `wallet_transfer`, `wallet_to_salary`, `beneficiary_payout`, `beneficiary_transfer`, `split_run`.
     - `status`: `success` (observed live), `pending`, `processing`, `retrying`, `failed`, `reversed`, `completed`, `partially_completed`, `skipped`.
     - `direction`: `in` (observed live), `out`, `all`.
   - **Formatting & Total Maps**: All UI screens, modals, receipts, and exports now format via `src/lib/api/formatters.ts` (`formatDestination`, `getDestinationHref`, `formatSource`, `formatCategory`, `formatTransactionType`, `formatTransactionDirection`, `formatNotificationText`). Destination links are rendered **only** when `type` is `"wallet"` or `"beneficiary"` and `id !== null`. Unknown statuses, types, and directions map to readable neutral labels without crashing.
2. **Notifications (`GET /notifications`)**:
   - Returns `{ data: [...], pagination: { total, page, limit, pages }, unreadCount }`.
   - Notification items carry plain `body` text and typed `data` (`{ autoSplit?: boolean, transactionId?: string, status?: string, nextStep?: string }`). `salary_received` (`data.autoSplit === false`) exposes both a link to the transaction (`/transactions?transactionId=...`) and a `"Run Now"` action. Observed live notification types: `salary_received`, `salary_account_issued`, `kyc_approved`.
3. **API Behavior Not in PRD — Auto-Split `< 50%` Expected Salary Rule**:
   - Live sandbox testing (`POST /salary-account/simulate-credit` and notification copy) confirmed the backend **does not run automatic splits when a credit is less than half of the user's expected monthly salary**, instead creating a `salary_received` notification with `data.autoSplit = false` prompting the user to use `Run Now`.
   - **UI Handling**: When unallocated confirmed funds exist and auto-split did not run (`salary_received` `data.autoSplit === false`, or confirmed balance `< expectedSalary / 2` with zero confirmed allocation), both `/dashboard` and `/split-rules` display `"This credit was below half of your expected monthly salary, so it was not split automatically. Use Run Now."` with `Run Now` enabled whenever KYC is approved, the salary account is active, at least one active rule exists, and confirmed balance `> 0`.
4. **Dashboard Modularity & Fault Isolation**:
   - Split the `~1000`-line `src/app/(app)/dashboard/page.tsx` into focused components under `src/components/dashboard/` (`dashboard-hero.tsx`, `dashboard-onboarding-banner.tsx`, `dashboard-alerts.tsx`, `dashboard-kpi-row.tsx`, `cash-flow-chart.tsx`, `cash-flow-helpers.ts`, `cash-flow-table.tsx`, `salary-partition-donut.tsx`, `recent-activity-card.tsx`, `dashboard-wallets-card.tsx`), each ~250 lines or under (`cash-flow-chart.tsx` at 263 lines, `dashboard-kpi-row.tsx` at 251 lines, all others <= 245 lines) with its own data hooks.
   - Added `error.tsx` for root (`src/app/error.tsx`), customer app (`src/app/(app)/error.tsx`), and auth (`src/app/(marketing)/(auth)/error.tsx`) route groups, plus `<SectionErrorBoundary>` around every dashboard widget and modal so an isolated render error shows `ErrorState` with Retry without blanking the page.

---

## 16. Auth Modals Over Blurred Landing Page (`/login`, `/signup`, `/forgot-password`)

### Architecture Choice — Shared `(marketing)` Layout Over Intercepting Routes
- Extracted the landing page into the shared Server Component `src/components/landing/landing-view.tsx` and moved `/`, `/login`, `/signup`, and `/forgot-password` under `src/app/(marketing)/` sharing `src/app/(marketing)/layout.tsx`.
- **Why shared layout instead of Next.js intercepting routes (`(.)login`)**: Intercepting routes require parallel slot routes plus duplicated direct-hit page trees; the shared `(marketing)` layout keeps `LandingView` mounted cleanly in one tree so clicking `Login` or `Get Started` opens the Radix Dialog immediately with zero reload/flash of the hero image, preserves the trigger element ref across transitions for exact Escape/`X` focus return, and handles direct URL visits, refreshes, and browser Back/Forward natively. Logged-in users (`ps_token` cookie) are redirected to `/dashboard` by `src/middleware.ts`.
- Deleted the standalone `AuthShell` (`src/components/auth/auth-shell.tsx`), `"Back to home"` link, and `"PaySplit — Automated Salary Splitting"` auth footer; added `robots: { index: false, follow: false }` metadata to `/login`, `/signup`, and `/forgot-password`.

### Overlay, Inertness, & Throttled Blur Performance
- `.auth-modal-overlay` uses `rgba(0, 0, 0, 0.4)` + `backdrop-filter: blur(10px)` when supported, falling back to solid `rgba(0, 0, 0, 0.72)` when `backdrop-filter` is unsupported and `rgba(0, 0, 0, 0.78)` with `backdrop-filter: none` under `@media (prefers-reduced-transparency: reduce)`.
- While any auth route dialog is open, `LandingBackdropWrapper` sets `inert` + `aria-hidden="true"` on the `LandingView` container, clamps height to `100dvh` (`overflow: hidden` on both container and `<html>`), traps keyboard focus inside Radix `[role="dialog"]`, closes to `"/"` on `Escape`/`X`/backdrop click, and restores focus to the `Login` / `Get Started` trigger.
- **CPU-throttled (`4x`) blur performance (`1440x900`)**: Opening `/login` over the blurred hero measured `594ms` (`requestAnimationFrame` settle after click) and keystroke input repaint inside the open blurred modal measured `132ms` with zero layout shift or scrollbar.

3. **Frame Pixel-Diff & Intentional Differences vs Figma PNGs**:
   - Pixel-diff measurements (`1440x900` modal crop vs `design/` frames, `<= 24` channel tolerance):
     - `design/auth-login-modal.png.png`: `23.03%` diff pixels (MAE `33.58`)
     - `design/auth-signup-details-modal.png`: `23.13%` diff pixels (MAE `34.93`)
     - `design/auth-email-code-modal.png`: `25.79%` diff pixels (MAE `42.39`)
     - `design/welcome-modal.png`: `20.20%` diff pixels (MAE `30.33`)
   - **Logged differences (WCAG 2.2 AA & PRD/API alignment)**:
     1. Primary `#33A7F5` CTA buttons (`Sign in`, `Continue`, `Verify email`, `Complete Signup`, `Continue to KYC`) use dark `#0A0A0A` ink (`text-primary-foreground`, >= `7.9:1` contrast) and `#1479C8` accessible link blue per `design/tokens.md` instead of white-on-`#33A7F5` (`2.6:1`).
     2. Signup step 1 collects `First Name`, `Last Name`, and `Email` (not `"Email or phone number"`) per `POST /auth/signup`, uses required `*` field indicators, and uses `"Sign in"` / `"Continue"` labels instead of generic `"Confirm"`.
     3. Welcome step stays inside the same Radix Dialog (`sm:max-w-[740px]`, no nested dialog, `hideClose`) and displays `"Income, wallets & rules"` (`wallets` instead of frame `"vaults"`).
     4. Figma PNG exports include ~40px outer white/shadow padding, accounting for border shadow variance in cropped diffs.

---

## 17. Split Run Contract (`GET /split-runs/{id}`), Breakdown Mapping & Sandbox Probe Status

### Real API Shape Observed (`GET /split-runs/{id}`)
- `SplitRunSchema` and `SplitRunsListResponseSchema` (`src/lib/api/schemas/common.ts`, unwrapped in `src/lib/api/split-run-helpers.ts`) match the real server fields: `id`, `trigger`, `status`, `baseAmount`, `availableAmount`, `toWallets`, `toBeneficiaries`, `fees`, `skipped`, `creditTransactionId` (`null` observed), `createdAt`, `completedAt`, and `transactions[]`. Missing money values remain `null` and render `"—"` with screen-reader `"not available"` text (never coerced to `0`).
- **Observed `trigger` & `status` Values**:
  - `trigger`: `"manual"` -> `"Manual run"` (observed); `"automatic"`, `"auto"`, `"salary_credit"`, `"scheduled"` -> `"Automatic run"`; unknown values render humanized neutral labels.
  - `status`: `"completed"` -> `"Successful"` (observed), `"partial"` / `"partially_completed"` -> `"Partially Completed"`, `"failed"` -> `"Failed"`, `"pending"` / `"processing"` -> `"Pending"`, unknown values map to `"unknown"` neutral badge.
- **Breakdown Rule Lookup & Limitations**:
  - `GET /split-runs/{id}` `transactions[]` (`wallet_allocation`, `beneficiary_payout`) carries `id`, `reference`, `type`, `status`, `title`, `direction`, `amount`, `signedAmount`, `fee`, `currency`, `category`, `destination { type, id, name }`, `narration`, `createdAt`, `completedAt` — it omits `ruleId`, `ruleName`, `priority`, and `requestedAmount`.
  - Accordingly, `Requested` was removed from the table, `transactions[]` is sorted ascending by `createdAt`, and rule name + priority are matched live by `destination.id` against `GET /split-rules` (`"Rule no longer exists"` / `"—"` when unmatched). Note: this displays the **current** rule name and priority rather than an immutable historical snapshot at execution time.
- **Derived Remaining & Fee Accounting**:
  - Cards compute `Salary Used = toWallets + toBeneficiaries`, display `Funds at start: baseAmount`, hide `Fees` when `fees === 0`, and derive `Remaining in Salary Account = availableAmount - toWallets - toBeneficiaries - fees` (`4990000` kobo on the captured run, styled neutral when `0`).
- **Remaining Live Sandbox Status (`not tested`)**:
  - Two sandbox edge cases remain **not tested** in live execution:
    1. Independent live check of post-run `/dashboard/summary` / `/salary-account` balance to confirm whether `fees` (`5000` kobo) deduct from the salary account (`4990000`) or net separately.
    2. Capturing a live non-empty `skipped[]` item shape from an insufficient-funds sandbox execution (UI rendering and error messaging are verified against fixtures).
  - Percentage-base execution in the sandbox was tested for the `₦100,000` + `₦20,000` fixed + `10%` scenario and confirmed `baseAmount` behavior (recorded in Section 18 below).

---

## 18. Verified Findings

Every claim below is marked **Verified** (observed directly in sandbox responses, source code, or automated tests) or **Not tested**:

- **No refresh endpoint (`Verified`)**: The API provides no `/auth/refresh` endpoint, so an expired token requires logging in again; `401` handling performs a single-flight `/api/auth/session` check, `/api/auth/logout`, query cache clear, and redirect to `/login?reason=session_expired`.
- **Under-50% auto-split rule (`Verified`)**: The server only runs automatic splits when an incoming salary credit is at least half of the user's expected monthly salary; otherwise it sends a `salary_received` notification (`data.autoSplit: false`) prompting the user to trigger **Run Now** (observed from a real notification payload).
- **No `draft` rule status (`Verified`)**: The API supports `active` and `paused` rule statuses only; there is no `draft` status.
- **Percentage base (`Verified` — single scenario tested; other edge cases `not tested`)**: Tested in the sandbox: with `₦100,000` available, a fixed `₦20,000` rule at priority `1` and a `10%` rule at priority `2`, the `10%` rule received `₦10,000`. Percentages are calculated on the run's base amount (funds available when the run starts, reported as `baseAmount`), not on the balance remaining after higher-priority rules. This matches the PRD's rule that the percentage base does not shrink. The API documentation's `"current balance"` description did not hold in this test. Only this one scenario was tested; insufficient-funds `skipped[]` item payloads and post-run fee balance deduction remain **not tested** live.
- **Real response shapes (`Verified` for observed payloads; non-empty `skipped[]` item fields `not tested` live)**: Paginated lists use `{ data, pagination }`; monetary values are integer kobo; transaction destinations are `{ type, id, name }` objects where `type` is `"wallet"`, `"beneficiary"`, or `"salary_account"` with a nullable `id`; split run detail (`GET /split-runs/{id}`) returns `trigger`, `status`, `baseAmount`, `availableAmount`, `toWallets`, `toBeneficiaries`, `fees`, `skipped`, `creditTransactionId`, `createdAt`, `completedAt`, and `transactions[]`.
- **Bugs found in testing and fixed (`Verified`)**:
  - Sample numbers (`₦850,000` / `₦750,000`) leaking into `/split-rules` and modals when `income` was `null`.
  - React runtime error (`"Objects are not valid as a React child"`) caused by rendering `transaction.destination` (`{ type, id, name }`) directly in `/dashboard`.
  - Split run summary cards showing `₦0` because the UI previously read wrong field names (`salaryAmount`, `totalToWallets`, `totalToBeneficiaries`, `remainder`) instead of `baseAmount`, `availableAmount`, `toWallets`, `toBeneficiaries`, and `fees`.
- **Not built, by choice (`Not built / Not tested`)**: Admin portal (`/admin/*` routes), profile photo upload/delete UI, and Push/SMS notification delivery (backend sandbox delivers email only). Reason: time-boxed to two days and the graded customer salary-splitting core came first.
- **Deviations from the PRD (`Verified`)**:
  - Combined **"Save & Create Split Rule"** optional workflow checkbox alongside **"Save Wallet"** / **"Save Beneficiary"** so users can stay in flow when onboarding destinations.
  - Uses API **`paused`** status (never client-faked `"draft"`) because the backend has no `draft` rule status.
  - Constrains rule priority inputs to **`1–10`** in the UI (default `10`, PRD priority semantics) while tolerating `1–100` values returned by the API.
  - Standardized all UI copy on **Wallet** (and top-level nav **Destinations**) instead of the Figma frames' `"vault"` wording.
