# PaySplit Screen Map

Comprehensive inventory of every route, screen, modal, component, and UI state derived from `/design/*.png`, `/design/tokens.md`, `/docs/prd.md`, `/docs/scope.md`, and `/docs/openapi.json`.

Design system baseline:
- Primary brand blue: `#33A7F5` (buttons/underline/series); accessible text blue on white: `#1479C8`; accessible button foreground on `#33A7F5`: `#0A0A0A`.
- Breakpoints verified: `360px` (mobile), `768px` (tablet), `1024px` (small desktop), `1440px` (desktop).
- Standard async states on every data-driven screen: **Loading** (skeletons), **Empty** (actionable CTA), **Error** (network vs 4xx vs 5xx copy + retry), **Success / Populated**, plus **Pre-KYC Gated** where applicable.

---

## 1. Public & Authentication (`/`, `/login`, `/signup`, `/forgot-password`)

### 1.1 Landing Page (`/`)
- **Source**: `Landing Page.png`, `Authentication.png` (`auth_tile_0`)
- **Components**:
  - Top marketing header: PaySplit brand logo, nav links (optional anchor links), `Login` link, `Get Started` primary CTA.
  - Hero section: headline, value proposition (salary splitting into Wallets and Beneficiaries), `Get Started` & `Login` CTAs, dashboard preview card/mockup.
  - Responsive layout: stacked hero + compact header menu on mobile (`360px`).
- **States**: Default public view; authenticated users visiting `/login` or `/signup` redirect to `/dashboard`.

### 1.2 Sign In (`/login`)
- **Source**: `Authentication.png` (`auth_tile_1`)
- **Components**:
  - Dark navy hero backdrop (`#0A0F1A` -> `#0E2A4A`) with centered auth card (`16px` radius).
  - Logo, heading `"Welcome back!"`, subtitle.
  - Email input, Password input with accessible show/hide toggle (paste & password managers allowed), `"Remember for 30 days"` checkbox, `"Forgot password"` link, `"Sign in"` submit button, `"Don't have an account? Create one"` link.
- **States**:
  - Default / validation error (inline field errors via `aria-describedby`).
  - Submitting (disabled button + spinner).
  - `401` invalid credentials alert (`aria-live="polite"`).
  - `401 ACCOUNT_SETUP_INCOMPLETE`: inline banner + automatic/one-click transition to `/signup?step=verify&email=...` so user finishes email verification & password setup.
  - `429` rate-limit cooldown message.
  - Network / `5xx` error banner.

### 1.3 Sign Up & Email Verification (`/signup`)
- **Source**: `Authentication.png` (`auth_tile_1`, `auth_tile_2`, `auth_tile_3`), PRD FR-01, OpenAPI `/auth/signup`, `/auth/email/verify`, `/auth/email/resend`, `/auth/password/set`
- **Components**:
  - **Step 1 — Account details**: First Name, Last Name, Email address (PRD/API alignment; password collected in Step 3 per API `setupToken` flow). `"Continue"` submit button, `"Already have an account? Sign in"` link.
  - **Step 2 — Email verification**: Heading `"Please check your email"`, masked/shown recipient email, accessible 6-digit OTP input group (supports paste, auto-advance without focus trap, keyboard navigation, backspace), `"Resend code"` button with server-driven `resendAvailableInSeconds` countdown, `"Verify email"` button.
  - **Step 3 — Set Password** *(Designed by me — matches API `POST /auth/password/set`)*: Password + Confirm Password inputs, live password requirements checklist (min 8 chars, uppercase, lowercase, digit, special character) + match validation, `"Create Password & Continue"` button.
  - **Welcome Modal** (`auth_tile_3`): `"Welcome to PaySplit, <FirstName>"`, 2-step summary (`Profile & Identity Verification`, `Setup Checklist`), CTAs `"Go to Dashboard"` and `"Continue to KYC"`.
- **States**:
  - `409` duplicate email (safe, non-enumerating or actionable sign-in link).
  - Invalid / expired verification code (`401`) and 5-attempt invalidation notice.
  - Resend cooldown active vs ready; `429` rate limit messaging.
  - `401` expired `setupToken` recovery (prompts resend / restart verification).
  - Password already set (`409`) -> link to Sign in.

### 1.4 Forgot & Reset Password (`/forgot-password`) *(Designed by me)*
- **Source**: OpenAPI `/auth/password/forgot`, `/auth/password/verify-code`, `/auth/password/reset`
- **Components**:
  - Step 1: Email input -> `"Send reset code"`.
  - Step 2: 6-digit reset code verification -> `"Verify code"` + resend option.
  - Step 3: New Password + Confirm New Password (same strength checklist & match check) -> `"Reset password"` -> success state with `"Sign in"` CTA.
- **States**: Validation errors, invalid/expired code (`401`), rate-limit (`429`), network error, success confirmation.

---

## 2. Authenticated App Shell & Global Modals

### 2.1 App Shell (`(app)/layout.tsx`)
- **Source**: `Dashboard.png`, `My Wallet.png`, `Split Rules.png`, `Transactions.png`, `Profile & Setting.png`
- **Components**:
  - Skip-to-main-content link (accessible first focus stop).
  - Sticky top navigation (`max-w-[1200px]` centered): PaySplit logo, primary tabs (`Dashboard`, `Transactions`, `Destinations`, `Split Rules` with active `#33A7F5` bottom indicator), quick search button/command trigger, Notifications bell button with unread count badge, User profile popover trigger (avatar + first name).
  - Mobile navigation (`360px`–`768px`): compact header + accessible drawer or bottom/tab navigation with >= 44px touch targets.
  - **Profile Popover**: User name, tier label (if exposed by API, e.g. Tier 1 / Tier 2), virtual salary account number + copy button (when active) or KYC status badge, account name, bank name, `"View Profile"` link (`/settings`), `"Log Out"` trigger.
  - **Sign-out Confirmation Dialog**: `"Sign out of PaySplit?"` with `Cancel` and `Sign out` buttons (focus trapped, Escape closes, focus restored).
  - **Notifications Drawer / Popover & Full View (`/notifications`)**: Unread filter, `"Mark all read"`, per-item `"Mark read"`, links to related transactions/KYC.

### 2.2 Complete Onboarding Modal & 4-Step Setup Checklist Modal
- **Source**: `Dashboard.png` (`dashboard_tile_1`), `Setup Checklist.png` (`setup_tile_0..3`), `Modal.png`
- **Components**:
  - **Onboarding Progress Modal**: `"Complete your account setup"`, percentage donut (`GET /setup/progress`), checklist items (`Signup Account`, `Complete KYC`, `Setup Checklist`) with `"Done"` badge or `"Start"` / `"Resume"` button.
  - **Setup Checklist Modal (`"Configure your Salary Partitions"`)**:
    - 4-step indicator: `Income` -> `Wallets` -> `Beneficiaries` -> `Rules`.
    - Step 1: Employer Name, Monthly Salary Amount (NGN -> kobo), Expected Payday Day of Month (`1`–`31`, with last-day-of-month helper).
    - Step 2: Create First Wallet (`name`, `categoryId`, `accentColor`, optional `targetAmount` + `"No Targeted Amount"` toggle).
    - Step 3: Create First Beneficiary (`bankCode`, 10-digit `accountNumber` with live resolve preview, `categoryId`, optional `narration`).
    - Step 4: Create First Split Rule (with review summary & explicit activation confirmation; saved as `paused` if pre-KYC, with activation disabled and explained).
- **States**: Loading progress, skippable steps (`Skip` / `Go Back`), validation errors, API errors.

---

## 3. Onboarding & KYC (`/onboarding/kyc`)

- **Source**: `KYC.png` (`kyc_tile_0..4`), `design/tokens.md`, PRD FR-03/04/05, OpenAPI `/kyc/*`
- **Layout**: Breadcrumb (`Dashboard / Onboarding`), page title `"Complete KYC"`, left 3-step vertical stepper (`Profile Basics`, `Identity Verification`, `Biometrics Liveness`) with `aria-current="step"` and text/icon states (not color-only), right step card.
- **Resume Behaviour**: Driven by `GET /api/v1/kyc/status` (`currentStep` and per-step status) so completed steps are never repeated.

### 3.1 Step 1 — Profile Basics
- **Components**: Country select (populated from `GET /kyc/countries`), Mobile Phone Number with country dial code prefix (`+234`, etc.), country-specific phone format validation, `"Continue"` button. **No Skip button** (country & phone are mandatory per FR-03).
- **States**: Loading countries, validation error (`INVALID_PHONE`, unsupported country), submitting, error retry.

### 3.2 Step 2 — Identity Verification (Country-Derived, No Region Re-Selection)
- **Rule**: Derived automatically from saved country (`region === "nigeria"` vs `"international"` from `/kyc/countries`), never asking for region a second time. `"Continue later"` link routes back to `/dashboard` leaving status `In progress` / `Not started`.
- **Nigeria Path**:
  - Method toggle: `Bank Verification Number (BVN)` vs `National ID (NIN)` (one is enough).
  - 11-digit masked/formatted identifier input + `*565*0#` helper text for BVN + TLS/encryption privacy note.
  - Optional verification-code sub-step (`2b`) if API requires OTP/challenge.
  - `"Verify <BVN|NIN>"` button.
- **International Path**:
  - Allowed methods from `/kyc/countries` (`Passport`, `Driver's License`), plus any jurisdiction fields returned by API.
  - Accessible file upload dropzone + keyboard-focusable `"Choose file"` button (WCAG 2.5.7): front (required) and back (optional/when applicable), PNG/JPG <= 2MB validation, preview + remove.
  - `"Submit for verification"` button.
- **States**:
  - `422 IDENTITY_NOT_FOUND` / `NAME_MISMATCH` / `DOB_MISMATCH` / invalid document -> actionable message showing what mismatched.
  - `429 ATTEMPTS_EXCEEDED` -> remaining attempts / cooldown message.
  - `503 PROVIDER_UNAVAILABLE` -> provider temporarily unavailable + retry later without promising success.
  - Invalid file type / size > 2MB -> inline validation error.

### 3.3 Step 3 — Biometrics Liveness *(Camera + Instructions Designed by me around `kyc_tile_2`)*
- **Components**:
  - **Pre-camera instructions card**: Lighting/framing tips, privacy notice, `"Start Camera"` button (requests `navigator.mediaDevices.getUserMedia`).
  - **Active camera view**: Live video preview with oval face guide, live status announcement (`aria-live="polite"`), `"Take shot"` capture button (captures PNG/JPG <= 2MB), `"Retake"` / `"Submit Selfie"` preview confirmation.
  - **Fallbacks**: Camera permission denied instructions + retry; no-camera fallback or graceful error banner; upload error / `422` (`no face` / `not live` / `face mismatch`); `409` if identity step incomplete.

### 3.4 KYC Status Banner & Result Modal (API-Driven)
- **Supported Statuses**: `Not started`, `In progress`, `Pending review`, `Action required`, `Approved`, `Rejected`, `Re-verification required`.
- **Rules**:
  - `Approved`: Success modal (`"Identity Approved"`, naming actual method used, CTA `"Continue to Setup Checklist"` / `"Go to Dashboard"`).
  - `Pending review`: Distinct neutral/amber pending banner & modal ("Under review — payouts remain locked until approved"), **never** styled green or called approved.
  - `Action required` / `Rejected` / `Re-verification required`: Clear reason and primary CTA to retry/resume the required step.
  - Sensitive identifiers (BVN, NIN) are always masked (`*******8239`).

---

## 4. Dashboard (`/dashboard`)

- **Source**: `Dashboard.png` (`dashboard_tile_0`, `dashboard_tile_1`), PRD FR-21
- **Components**:
  - **Hero Header**: Dark navy banner, time-aware greeting (`"Good Afternoon, <FirstName>!"`), current date, rotating/latest notification card (`View >`), action buttons: `"Export"` (links to statement export), `"+ Create Wallet"`, and conditional `"Run Now"` CTA (when KYC approved + active salary account + unallocated eligible funds > 0 + active rules exist).
  - **Verification / Setup / Eligibility Prompt Banner** (when incomplete or action needed):
    - Unverified / KYC pending / Action required / Rejected -> status pill, explanation of locked actions, next-step CTA.
    - Provisioning pending / failed / `actionRequired: "add_bvn_or_nin"` -> inline recovery action.
    - Expected salary day passed with no confirmed salary -> `"Salary still awaited"` notice (never shown as completed split).
  - **4 KPI Cards**:
    1. *Salary Account Balance*: Masked/unmasked toggle (eye icon with accessible label), balance in NGN, masked/copyable account number + `"View Account Details"` modal/drawer trigger (shows account name, account number, bank name, copy & share, provisioning state).
    2. *Split Allocation*: Total allocated (current period) + active rule count + % of baseline salary.
    3. *Total in Wallets*: Cumulative Wallet balance + Wallet count + targets count.
    4. *Next Expected Salary & Split Run*: Clearly labelled `"Expected"` date (resolved for short months, e.g., 31st -> 28th/29th/30th), Fund Status badge (`Available` / `Awaited` / `Unavailable` / `Pending`).
  - **Salary Allocation & Split Cash Flow Chart** (`GET /dashboard/cash-flow`): Grouped/stacked bar chart rendered with `Recharts` (Wallets `#33A7F5`, Beneficiaries `#0F0F10`), date range selector, plus an accessible data-table alternative toggle.
  - **Salary Partition Donut**: Shows Salary Remaining in center, Wallets vs Beneficiaries breakdown, `"See rules >"` link.
  - **Recent Activity & Splits Table**: Search input, `All` / `Wallets` / `Beneficiaries` filter pills, rows linking to Transaction Detail drawer, `"View Full Ledger >"` link (`/transactions`).
  - **Wallets Summary Card**: Top Wallets with category icon, balance, link to `/destinations/wallets/[id]`, `"View all >"`.
- **States**:
  - Loading skeletons for hero KPIs, charts, table, Wallets list.
  - Empty states: `No salary received yet` (`₦0.00`), `No Wallets yet` (with `Create Wallet` CTA), `No activity yet`, `Provisioning pending`, `Salary expected but not received`.
  - Error states per query section with Retry.

---

## 5. Destinations — Wallets & Beneficiaries (`/destinations`)

- **Source**: `My Wallet.png` (`wallet_tile_0..2`), PRD FR-09..13
- **Top Tabs**: `Wallets` | `Beneficiaries` (synced to URL query `?tab=wallets|beneficiaries`).

### 5.1 Wallets Tab (`/destinations?tab=wallets`)
- **Components**:
  - Header with `"+ Create Wallet"` CTA.
  - Wallet Cards Grid: Accent-tinted surface (`green`, `orange`, `purple`, `blue`, `red`, `yellow`, `teal`, `pink`), category badge, balance, **non-interactive** accessible `<progress>` / `role="progressbar"` (only rendered when `targetAmount` is set, with informational-goal note), created date, `"View wallet ->"` link.
  - `"All Wallet Activity"` Table: Search input, `All` / `Money in` / `Money out` tabs, pagination, row click opens transaction detail.
- **Create / Edit Wallet Modal**:
  - Fields: Wallet Name (required), Category select (from `GET /categories`), Accent Color select (from `GET /wallets/accent-colors`), Budget Target Amount (optional positive NGN -> kobo) + `"No Targeted Amount"` checkbox.
  - Actions on Create: `"Save Wallet"` and `"Save Wallet and Create Split Rule"` (navigates to `/split-rules?action=create&destinationType=wallet&destinationId=<id>`).
- **States**: Loading skeletons, Empty (`"No Wallets created"` + CTA), `409 WALLET_NAME_TAKEN`, error retry.

### 5.2 Wallet Detail (`/destinations/wallets/[id]`)
- **Source**: `wallet_tile_1`, `wallet_tile_2`, PRD FR-10, FR-11
- **Components**:
  - Breadcrumb (`Dashboard / Destinations / <Wallet Name>`), `"Edit Wallet"`, `"Delete Wallet"` (blocked with explanation if balance > 0 or pending transactions exist; confirms cascading rule deletion if empty), and `"Move to Salary Account"` button (disabled with explanation pre-KYC or when balance = 0; hidden/disabled if unsupported).
  - 4 Summary Cards: `Available Balance`, `Total Allocated`, `Total Moved Back`, `Pending Amounts` (when > 0) / `Goal Progress Target` (only if `targetAmount` set, explicitly labelled *"Target is informational only and does not lock funds"*).
  - Quick edit/remove target controls.
  - **Linked Split Rule Card**: Displays method, value, priority, status, last modified. If rule exists -> `"Reconfigure Rule"` (routes to edit that rule); if none -> `"Create Split Rule"` (routes to rule creation with this Wallet preselected).
  - **Wallet Transaction History**: Search, `All` / `Allocated` / `Moved` tabs, pagination, row opens transaction detail.
- **Move to Salary Account Flow** *(Designed by me)*:
  - Step 1: Amount entry (rejects <= 0 or > available balance, quick-fill `Max`).
  - Step 2: Confirmation screen showing Source Wallet, Destination Salary Account (name, number, bank), Amount, and Fees (displayed only if returned by API; never an invented `₦0.00` fee).
  - Step 3: Submit (`POST /wallets/{id}/move`) with per-intent `Idempotency-Key` (reused on retry) and in-flight lock preventing double submission -> result state (Success / Pending / Failed).

### 5.3 Beneficiaries Tab (`/destinations?tab=beneficiaries`)
- **Source**: `wallet_tile_0`, PRD FR-12
- **Components**:
  - Header with `"+ Add Beneficiary"` CTA.
  - Filter tabs (`All` / `Active` / `Paused`), search input (name, bank, last digits).
  - Table (collapses to cards on mobile): Recipient/Account Name, Bank Name, **Masked Account Number** (`******4857` with per-row reveal toggle), Category, Next Split / Linked Rule status, Actions (`View`, `Edit`, `Delete` with confirmation explaining history is preserved).
- **Add / Edit Beneficiary Modal**:
  - Fields: Bank Name (searchable select from `GET /banks`), Account Number (10-digit NUBAN), live Account Name Resolution (`POST /beneficiaries/resolve` triggered at 10 digits with loading spinner, resolved green check banner `"Ali Dabbs ✓"` for confirmation, or `422 ACCOUNT_NOT_FOUND` / `503 BANK_LOOKUP_UNAVAILABLE` fallback), Category select (`GET /categories`), optional Narration.
  - Actions on Create: `"Save Beneficiary"` and `"Save Beneficiary and Create Split Rule"` (navigates to rule creation with Beneficiary preselected). Clear helper note: *"Saving a beneficiary never initiates a transfer."*
  - Edit allows updating category, narration, or active/paused status.

### 5.4 Beneficiary Detail (`/destinations/beneficiaries/[id]`)
- **Source**: `wallet_tile_1`, `wallet_tile_2`, PRD FR-13
- **Components**:
  - Back link, Edit & Remove actions (removing preserves historical transfers).
  - `Total Allocated` summary card.
  - **Linked Split Rule Card**: Shows existing rule with `"Reconfigure Rule"`, or `"Create Split Rule"` if none.
  - **Account Details Card**: Account number **masked by default** with reveal toggle + copy button, Account Name, Bank Name, Category, Narration, Date Added. (No Wallet balance, no KYC verification section.)
  - **Transfer History Table**: Paginated, searchable (`GET /beneficiaries/{id}/transactions`), per-row receipt download & detail drawer.

---

## 6. Split Rules & Split Runs (`/split-rules`, `/split-rules/[id]`, `/split-runs/[id]`)

### 6.1 Split Rules List (`/split-rules`)
- **Source**: `Split Rules.png`, PRD FR-14..18
- **Components**:
  - Header: `"Split Rules"`, `"Run Now"` button (gated with explanation if pre-KYC / inactive salary account / zero unallocated funds / no active rules), `"+ Add New Rule"` button.
  - **Baseline & Allocation Summary Card**: Monthly Salary Baseline (or user-entered preview reference amount), Total Allocated, Unallocated Remainder, Next Expected Split Date (`Expected`), Segmented Progress Bar + accessible text legend showing amounts & percentages (not color-only).
  - **Rules Table** (mobile card list): Priority (`1`–`10`, with up/down reorder buttons and priority badge), Rule Name, Destination (with Wallet/Beneficiary badge), Method & Value (`₦50,000` or `15%`), Status (`Active`, `Paused`, plus warning sub-badge `"Blocked: KYC required"` / `"Salary account inactive"` when rule cannot execute), Allocated This Month, Actions (`View`, `Pause/Resume` disabled with reason pre-KYC, `Edit`, `Delete`).
  - Filter Tabs: `All` | `Active` | `Paused` + Search input (API has no `draft` status; pre-KYC rules are saved as `Paused`).
  - **Recent Split Executions Section** *(Designed by me)*: Distinct table/list of past automatic and manual `Run Now` executions (`GET /split-runs`) linking to `/split-runs/[id]`.

### 6.2 Create / Edit Split Rule Modal or Flow *(Review Step Designed by me)*
- **Source**: `Split Rules.png`, PRD FR-14..16
- **Step 1 — Configure Rule**:
  - Rule Name (required, max 80).
  - Priority (`1`–`10` number input + `-` / `+` stepper buttons; default `10`; helper `"1 runs first; equal priority runs earlier-created first"`).
  - Destination Type radio cards (`Move to Wallet` / `Send to Beneficiary`).
  - Destination select: shows current balance/bank; **destinations that already have a rule are disabled with `"Rule exists — Reconfigure"` link** (enforces 1 rule per destination).
  - Allocation Method toggle (`Fixed amount (₦)` / `Percentage (%)`) + Value input.
  - Helper text on Percentage: *"Calculated from your original confirmed salary, not the remainder after higher-priority rules."*
  - Live Allocation Preview against baseline salary (or editable preview salary): validates total percentage <= 100%, rounds down in integer kobo, shows projected allocated vs unallocated remainder, and displays `"Estimated, final amounts calculated by the server"`.
  - Actions: `"Save Paused"` (available pre-KYC) or `"Review & Activate"`.
- **Step 2 — Review & Activate Confirmation** *(Designed by me)*:
  - Displays full summary: Rule Name, Destination & Category, Method & Value, Priority, Projected Amount on baseline salary (*"Estimated, final amounts calculated by the server"*).
  - Explicit confirmation checkbox/action `"Confirm & Activate Rule"` (if pre-KYC: button stays visible and **disabled with explanation** that KYC approval is required to activate; user can save as `Paused`).

### 6.3 Split Rule Detail (`/split-rules/[id]`) *(Designed by me)*
- **Components**: Clear distinction between **Rule Configuration** (the instruction) and **Execution History** (historical processing records for this rule), Edit / Pause / Resume / Delete controls, eligibility/readiness status banner.

### 6.4 Run Now Flow & Split Execution Detail (`/split-runs/[id]`) *(Designed by me)*
- **Source**: PRD FR-18, FR-19, FR-20, OpenAPI `/split-runs`
- **Run Now Review Modal**:
  - Displays current eligible unallocated salary balance and ordered list of active rules (sorted by priority, then createdAt) with projected allocations (*"Estimated, final amounts calculated by the server"*), flagged `Skipped: Insufficient Funds` items, and projected remainder staying in salary account.
  - Explicit `"Confirm & Run Split"` button (disabled while in-flight, sends per-action `Idempotency-Key` reused on retry, no optimistic balance updates).
- **Run Now Result & Execution Detail (`/split-runs/[id]`)**:
  - Labelled clearly as **Manual Run** vs **Automatic Run**, Timestamp, Salary Used, Total to Wallets, Total to Beneficiaries, Remaining in Salary Account, Overall Status (`Successful`, `Partially Completed`, `Failed`, `Pending`).
  - Per-rule Breakdown Table: Priority, Rule Name, Destination, Requested Amount, Actual Amount, Status (`Success`, `Pending`/`Processing`, `Failed`, `Skipped: Insufficient Funds` with requested vs available amounts), and direct link to resulting Transaction & Receipt.

---

## 7. Transactions, Receipts & Statements (`/transactions`)

- **Source**: `Transactions.png`, PRD FR-22, FR-23
- **Components**:
  - Header: `"Transactions"`, `"Export CSV"` and `"Export PDF"` buttons (handles filtered range as Blobs via `URL.createObjectURL` + immediate `URL.revokeObjectURL`).
  - **Filter Bar (URL-synced)**:
    - Type tabs/select: `All`, `Salary received`, `Wallet allocation`, `Beneficiary transfer`, `Wallet to salary` (and fees/refunds/reversals when present).
    - Status filter: `All`, `Pending`, `Success`, `Failed`, `Retrying`, `Reversed`.
    - Destination filter (Wallet or Beneficiary), Date Range (`from` / `to` YYYY-MM-DD), Search input (reference or description).
  - **Table (Desktop) / Compact Card List (Mobile)**: Reference, Destination/Description, Type/Category, Date & Time, Status badge (icon + label + color), Signed Amount (`+₦...` green for incoming, `-₦...` blue for Wallet allocation, `-₦...` red for Beneficiary transfer).
  - Pagination controls.
- **Transaction Detail Drawer / Modal**:
  - Total / Signed Amount, Status badge (uncertain/processing provider response never shown as definitive failure), Transaction Reference, Type, Timestamp, Source Account/Wallet, Destination Account/Wallet/Beneficiary, Related Split Rule / Execution link, Provider Reference, Fees, Failure Reason & next step (when failed).
  - `"Download Receipt (PDF)"` button for completed transactions.

---

## 8. Settings & Notifications (`/settings`, `/notifications`)

- **Source**: `Profile & Setting.png`, PRD FR-24, FR-25
- **Components**:
  - **Left Column**: Profile avatar (upload/remove photo via `/users/me/profile-image`, PNG/JPG/WebP <= 5MB), Name, Tier badge, Account ID (copyable), Member Since, Dedicated Salary Account Card (Account Number + copy + share, Account Name, Bank Name, provisioning status, and `add_bvn_or_nin` recovery form if `actionRequired`), Wallets quick links, Support link.
  - **Right Column**:
    - *Personal Details*: First Name, Last Name (read-only/locked notice after KYC approval per `409 NAME_LOCKED`), Email (read-only), Phone Number (validated by country format).
    - *KYC & Verification Status Card*: Current status badge, masked ID info, next step CTA (`/onboarding/kyc`).
    - *Salary Income Source*: Employer Name, Monthly Salary Amount, Expected Payday Day of Month (`1`–`31`), helper explaining `"expected"` vs confirmed.
    - *Notification Preferences*: Email / Push / SMS tabs (from `GET/PUT /users/me/notification-preferences`; Email notifications are delivered today while Push & SMS preferences are saved server-side for future delivery and labelled accordingly), clearly separating **Mandatory Security & Service Notices** (locked on) from **Optional Activity Notifications** (`Salary received`, `Split completed`, `Transfer updates`, `Account updates`).
    - *Security*: Change Password form (Current Password, New Password, Confirm New Password + requirements checklist; warns that changing password signs out other devices).
- **Notifications Page (`/notifications`)**: Full paginated list with unread filter, mark read, mark all read.

---

## 9. Admin Portal (Optional Stretch — `/admin/*`)

- **Source**: `Admin Login@2x.png`, `Admin Dashboard.png`, `Manage Users.png`, `Settings.png`, `Analytics.png`
- **Routes**:
  - `/admin/login`: Separate admin sign-in (`POST /admin/auth/login`).
  - `/admin`: Overview KPI cards (Total Users, Verified Users, Pending Verification / Unverified, Total Salary Paid), Recent Users, Recent Salary Payments.
  - `/admin/users`: Searchable/filterable user list (`All` / `Verified` / `Unverified`), eligibility check for test salary pay-in, Pay Salary modal (only for verified users with active salary account).
  - `/admin/users/[id]`: User header + KPIs + Tabs (`Transactions`, `Split Rules`, `Wallets`, `Beneficiaries`, `Profile & Verification` with masked IDs and KYC checklist).
  - `/admin/settings`: Admin profile edit (`firstName`, `lastName`, `phoneNumber`) + Change Password.

---

## 10. PRD Empty, Loading & Error States Matrix

| State | Screen(s) | UI Copy & Primary Action |
|---|---|---|
| Loading | All pages | Layout-matched skeleton placeholders (`aria-busy="true"`, no layout shift) |
| No Wallets created | Dashboard, Destinations | `"No Wallets yet"` + `"Create Wallet"` CTA |
| No Beneficiaries saved | Destinations | `"No Beneficiaries saved"` + `"Add Beneficiary"` CTA |
| No split rules created | Split Rules | `"No split rules yet"` + `"Create Split Rule"` CTA |
| No salary received yet | Dashboard | `₦0.00` balance + `"Share salary account details"` CTA (or complete KYC first) |
| Salary account provisioning pending | Dashboard, Settings | `"Provisioning in progress"` banner with refresh status button |
| Salary account provisioning failed / `add_bvn_or_nin` | Dashboard, Settings | Explanation + BVN/NIN submission or support next step |
| Salary expected but not received | Dashboard, Split Rules | `"Salary still awaited"` status badge (never marked completed) |
| No transactions available | Dashboard, Transactions | `"No activity yet"` (with clear filters CTA if filtered) |
| KYC Not started / In progress / Action required / Rejected / Re-verification | App-wide gating & KYC | Clear status badge, restricted-actions notice, `"Complete KYC"` / `"Resume KYC"` / `"Retry Verification"` CTA |
| KYC Pending review | Dashboard, KYC | `"Verification pending review"` neutral/amber state; restricted actions stay disabled |
| Provider temporarily unavailable | KYC, Beneficiary resolve, Run Now | `"Verification/banking provider temporarily unavailable. Please try again shortly."` (never promises retry will succeed) |
| Split pending / partially completed / failed | Split Runs, Dashboard | Explicit status badge + per-rule breakdown showing skipped/pending/failed items |
| Transfer pending / failed / reversed | Transactions, Beneficiary Detail | Status pill + failure reason / reconciliation note (uncertain provider response shown as pending/processing) |
| Network / 4xx / 5xx error | All screens | Distinct error copy per error class + `"Try again"` button via `ErrorState` |
