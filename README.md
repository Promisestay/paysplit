# PaySplit Web App

Frontend web application for **PaySplit** — automated salary splitting into purpose-based Wallets and external Beneficiaries, built with Next.js App Router, TypeScript (strict), Tailwind CSS, Radix UI, TanStack Query, React Hook Form + Zod, and a hardened BFF cookie proxy.

## Prerequisites

- Node.js 20.17+ or 22.x (`v22.12.0` tested)
- npm 10+

## Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Purpose | Default / Example |
|---|---|---|
| `PAYSPLIT_API_BASE_URL` | Server-side upstream API base URL used by the Next.js BFF proxy | `https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1` |
| `NEXT_PUBLIC_APP_URL` | Canonical origin used for same-origin CSRF checks on mutating proxy requests | `http://localhost:3000` |
| `COOKIE_SECURE` | Set `true` in HTTPS production environments, `false` for local HTTP | `false` |

Never commit `.env`, access tokens, passwords, or sandbox secrets.

## Setup & Commands

```bash
npm install
npm run gen:api
npm run dev
```

Open `http://localhost:3000`.

### Quality & Test Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

## Architecture Overview

- **BFF Cookie Proxy (`src/app/api/auth/*`, `src/app/api/proxy/[...path]/route.ts`)**:
  - Stores JWT tokens in `httpOnly`, `SameSite=Lax`, `Secure` (production) cookies (`ps_token`) with `maxAge` derived from the JWT `exp` claim.
  - Hardens upstream forwarding: fixed base URL, path traversal & allowlist validation (`sanitizeProxyPath`), same-origin verification on mutating HTTP methods, strips client `Authorization` headers, forwards `Idempotency-Key` on money-moving mutations, and always clears cookies on logout.
  - Middleware (`src/middleware.ts`) protects authenticated customer routes (`/dashboard`, `/destinations`, `/split-rules`, `/split-runs`, `/transactions`, `/onboarding`, `/settings`, `/notifications`).
- **Money & Allocation Engine (`src/lib/money/`)**:
  - Integer-kobo conversion (`toKobo`, `koboToNairaString`) and `Intl.NumberFormat("en-NG")` formatting (`formatNgn`) with zero floating-point arithmetic.
  - Deterministic rule sorting (`priority` ascending, `createdAt` tie-breaker), percentage calculation against original salary rounded **down** (`Math.floor`) to integer kobo, insufficient-funds skipping, and remainder retention.
- **API Boundary (`src/lib/api/`)**:
  - OpenAPI-generated types (`docs/openapi.json` -> `src/lib/api/openapi.generated.ts`) paired with lenient Zod `.passthrough()` response schemas, centralized error normalization (`error-normalizer.ts`), and single-flight `401` session handling (`client.ts`).
- **UI & Exports (`src/components/`, `src/app/`, `src/lib/export/`)**:
  - WCAG 2.2 AA accessible Radix UI primitives, `QueryBoundary` / `EmptyState` / `ErrorState`, `Recharts` with accessible data-table toggle, and lazy-loaded `jsPDF` with embedded `NotoSans-Regular.ttf` (`public/fonts/NotoSans-Regular.ttf`) for `₦` rendering in PDF receipts and statements.

## Sandbox Testing Notes

- Registration uses the API's 3-step email OTP flow (`POST /auth/signup` -> `POST /auth/email/verify` -> `POST /auth/password/set`).
- In the Nigeria KYC sandbox flow (`Dojah`), BVN `22222222222` passes Step 2 (`identityStatus: "passed"`) and advances to biometric liveness.
- Once KYC is approved and a virtual salary account is active, the **Account Details** modal includes a clearly labelled **Sandbox: Simulate salary** action (`POST /salary-account/simulate-credit`).

## Deployment (Vercel)

1. Import the repository into Vercel (`vercel.json` included).
2. Configure `PAYSPLIT_API_BASE_URL`, `NEXT_PUBLIC_APP_URL` (your `https://<app>.vercel.app` URL), and `COOKIE_SECURE=true`.
3. Deploy via `vercel --prod` or Git integration.
