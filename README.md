# PaySplit Web App

**PaySplit** is a web application for salaried professionals that automates splitting incoming paychecks into goal-based **Wallets** and external bank **Beneficiaries** in deterministic priority order. The customer web app built here covers the public landing page, modal authentication flows (`/login`, `/signup`, `/forgot-password`) over a blurred landing backdrop, 3-step email OTP signup with a Welcome modal, country-derived KYC onboarding with live camera capture, interactive Setup Checklist, Dashboard overview and cash-flow visualizations, Wallets and Beneficiaries management (`Move to Salary Account`, NUBAN bank lookup, masked accounts), Split Rules priority/review/Run Now workflows, Split Execution detail and history, Transactions with filtering and CSV/PDF receipts & statements, Notifications, and Settings, backed by a hardened Next.js BFF cookie proxy.

## Live Demo & Repository

- **Live URL**: https://paysplit-topaz.vercel.app
- **Repository**: https://github.com/Promisestay/paysplit.git

## How to Try It

1. Open the app and click **Get Started** (`/signup`) to register with your own email address (a 6-digit verification code is emailed by the backend).
2. Complete KYC onboarding in the provider sandbox (`/onboarding/kyc`). Camera access is required for biometric liveness; Nigeria sandbox identity test values come from the KYC provider's sandbox documentation and are provided in the submission message (never stored in this repository).
3. Once KYC is approved and your virtual salary account is active, open **Account Details** from `/dashboard` or `/settings` and click **Sandbox: Simulate salary** to credit the salary collection account.
4. Click **Run Now** (or simulate a credit of at least half your expected monthly salary to observe automatic splitting), then inspect `/split-runs/[id]`, `/transactions`, and `/destinations`.

> **Sandbox notice**: All accounts, salary credits, wallet allocations, beneficiary payouts, and fees run in the backend sandbox only. No real money moves.

## Setup and Run

### Prerequisites

- **Node.js**: `22.x` (`@types/node` `^22.10.5` in `package.json`; `v22.12.0` tested locally; `package.json` omits an `engines` field)
- **npm**: `10+`

### Installation & Local Environment

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

   Configure the three environment variables:

   | Variable | Purpose |
   |---|---|
   | `PAYSPLIT_API_BASE_URL` | Server-side upstream API base URL including `/api/v1` (used strictly by the Next.js proxy) |
   | `NEXT_PUBLIC_APP_URL` | Canonical origin checked on mutating proxy requests (`http://localhost:3000` locally, your Vercel domain in production) |
   | `COOKIE_SECURE` | Sets the `Secure` attribute on session cookies (`false` for local HTTP, `true` for HTTPS production) |

3. Start the development server or build for production:

   ```bash
   npm run dev
   ```

   Production build and local server:

   ```bash
   npm run build
   npm start
   ```

## Scripts

| Task | Command |
|---|---|
| ESLint check | `npm run lint` |
| TypeScript strict check | `npm run typecheck` |
| Unit & MSW component tests | `npm test` |
| Vitest watch mode | `npm run test:watch` |
| Playwright E2E & `axe` WCAG 2.2 AA suite | `npm run test:e2e` |
| Regenerate OpenAPI TypeScript client types | `npm run gen:api` |
| Production build & start | `npm run build` / `npm start` |

## Architecture Overview

- **Folder Structure**:
  - `src/app/(marketing)/`: Public landing backdrop (`layout.tsx`, `page.tsx`) and modal auth routes (`/login`, `/signup`, `/forgot-password`).
  - `src/app/(app)/`: Authenticated customer workspace (`/dashboard`, `/destinations`, `/destinations/wallets/[id]`, `/destinations/beneficiaries/[id]`, `/split-rules`, `/split-rules/[id]`, `/split-runs/[id]`, `/transactions`, `/notifications`, `/onboarding/kyc`, `/settings`).
  - `src/app/api/`: BFF auth handlers (`/api/auth/login`, `/api/auth/set-password`, `/api/auth/session`, `/api/auth/logout`, `/api/auth/change-password`) and `/api/proxy/[...path]/route.ts`.
  - `src/components/`: UI primitives (`ui/`), `AppShell` navigation, modular dashboard widgets (`dashboard/`), and feature modals/forms (`auth/`, `destinations/`, `kyc/`, `onboarding/`, `split-rules/`, `transactions/`).
  - `src/context/`: Session provider (`session-context.tsx`) and global 3px navigation progress/status provider (`navigation-feedback-context.tsx`).
  - `src/lib/`: API client/formatters/hooks/Zod schemas (`api/`), integer-kobo money & split engine (`money/`), CSV/PDF statement generators (`export/`), shared selectors (`hooks/`), and utilities (`utils/`).
  - `src/test/` and `e2e/`: Vitest + MSW setup/screen integration suite and Playwright + `@axe-core/playwright` specs.
- **BFF Proxy & `httpOnly` Cookie Session**: Authentication handlers store the upstream JWT in an `httpOnly`, `SameSite=Lax` cookie (`ps_token`) with `maxAge` derived from the JWT `exp` claim. `/api/proxy/[...path]` forwards only to `PAYSPLIT_API_BASE_URL`, blocks path traversal and non-allowlisted prefixes, validates `Origin`/`Referer` on mutating methods, strips incoming client `Authorization` headers, injects the server-side Bearer token, forwards `Idempotency-Key` on money-moving mutations, and clears the cookie on logout even if the upstream call fails. `src/middleware.ts` enforces cookie checks on customer routes and redirects logged-in users away from `/login`, `/signup`, and `/forgot-password`.
- **API Client & Error Normalizer**: `src/lib/api/client.ts` wraps `fetch` with a 30s `AbortController` timeout and single-flight `401` handling (one `/api/auth/session` check, `/api/auth/logout`, cache clear, and `/login?reason=session_expired` redirect). `src/lib/api/error-normalizer.ts` maps validation errors, domain error codes (`KYC_REQUIRED`, `ACCOUNT_SETUP_INCOMPLETE`, `ALLOCATION_EXCEEDS_SALARY`, etc.), timeouts, and 4xx/5xx failures into user-facing titles, descriptions, and field errors.
- **Zod Boundary Schemas**: `src/lib/api/schemas/common.ts`, `src/lib/api/formatters.ts`, and `src/lib/api/split-run-helpers.ts` validate API responses with lenient `.passthrough()` schemas, unwrap nested payloads once, render structured `destination` objects (`{ type, id, name }`) and `category` objects cleanly, preserve missing monetary values as `null` (`"—"` with accessible `"not available"` text), and map unknown status/type enums to neutral labels.
- **Money Engine in Integer Kobo**: `src/lib/money/kobo.ts` and `src/lib/money/split-engine.ts` convert amounts to integer kobo (`toKobo`, `koboToNairaString`), format via `Intl.NumberFormat("en-NG")` (`formatNgn`), sort active rules deterministically (`priority` ascending, `createdAt` tie-breaker), round percentage allocations down (`Math.floor`), leave remainders in the salary account, and flag insufficient funds. Client-side PDF receipts and statements (`src/lib/export/statements.ts`) lazy-load `jsPDF` with embedded `NotoSans-Regular.ttf` so the `₦` glyph renders accurately.
- **TanStack Query Server State**: `src/lib/api/hooks.ts` manages all fetched API data, caching, and post-mutation invalidation via structured `queryKeys` without duplicating server entities in React Context.
- **Error Boundaries & Loading States**: Root (`src/app/error.tsx`), customer (`src/app/(app)/error.tsx`), auth (`src/app/(marketing)/(auth)/error.tsx`), and per-section `<SectionErrorBoundary>` boundaries isolate failures with `<ErrorState>` retry actions. Every route group and dynamic route includes a layout-matched `loading.tsx`, `<Suspense>` boundaries wrap async dashboard charts, buttons expose `aria-busy` spinners, a 3px top progress bar appears after a 150ms delay, and requests exceeding 5s display `"Still working, this is taking longer than usual"`.

## Deployment (Vercel)

1. Connect `https://github.com/Promisestay/paysplit.git` to a Vercel project (`vercel.json` specifies `"framework": "nextjs"`).
2. Set the production environment variables in Vercel Project Settings:
   - `PAYSPLIT_API_BASE_URL=https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1`
   - `NEXT_PUBLIC_APP_URL=https://paysplit-topaz.vercel.app`
   - `COOKIE_SECURE=true`
3. Deploy via Vercel Git integration or `vercel --prod`. Note: post-deployment end-to-end checks on the live `vercel.app` host after the final local build are **not tested** from this local workspace.

## Known Limitations & What Was Not Built

- **Not built**:
  - **Admin portal** (`/admin/*` routes other than middleware token guarding) — not tested / deferred to prioritize the core customer salary-splitting flows within the two-day window.
  - **Profile photo upload/removal UI** — deferred; profile details, tier, account ID, and legal-name lock post-KYC are built.
  - **Push and SMS notification delivery** — not implemented/tested on the backend sandbox (sandbox delivers email only; notification preferences group mandatory vs optional channels).
- **Known limitations**:
  - **No `/auth/refresh` endpoint**: expired JWTs require signing in again (with a 30-day session option via `"Remember for 30 days"`).
  - **Live rule lookup on `/split-runs/[id]`**: `GET /split-runs/{id}` omits rule names, priorities, and requested amounts on its `transactions[]` items, so the breakdown matches `destination.id` against current `GET /split-rules` data rather than a historical snapshot.
  - **Untested live sandbox edge cases (`not tested`)**: live server `skipped[]` JSON shape for an insufficient-funds run and independent post-run salary balance verification of fee deduction on the server (`availableAmount - toWallets - toBeneficiaries - fees` is verified locally against the captured completed run fixture, while fee accounting on the salary account balance was not verified in a separate post-run balance probe).
  - **Client-side PDF exports**: receipts and statements are built in-browser from API JSON via `jsPDF` rather than server-signed PDF binaries.

## Related Documentation

- [TOOLS.md](TOOLS.md) — Technology choices, tradeoffs, and AI workflow review
- [DECISIONS.md](DECISIONS.md) — Architecture decisions, API vs PRD reconciliation, visual audits, and verified findings
- [DEMO_SCRIPT.md](DEMO_SCRIPT.md) — Walkthrough guide for demonstrating PaySplit end-to-end
