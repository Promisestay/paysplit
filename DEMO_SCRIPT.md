# PaySplit Demo Script (3–5 Minutes)

## 1. Landing & Modal Authentication (0:00 – 0:55)
1. Open `/` — show the PaySplit hero (`Arimo` headline, store badges marked `"Coming soon"`, laptop dashboard preview) and scroll briefly to `#about-paysplit`, `#blog`, and `#contact`.
2. Click **Get Started** (`/signup`) — point out that `/signup`, `/login`, and `/forgot-password` open as Radix modals directly over the blurred landing backdrop with body scroll locked (`inert` background) and Escape/`X` returning focus cleanly to the trigger:
   - Fill **First Name**, **Last Name**, and **Email** (`POST /auth/signup`).
   - Show the 6-digit **Email Verification** OTP boxes (`resendAvailableInSeconds` countdown, paste support, 5-attempt limit note).
   - Show **Create Password** with the live strength checklist and confirmation check (`POST /auth/password/set`).
   - Show the **Welcome to PaySplit** view inside the same modal with **Go to Dashboard** and **Continue to KYC**.
3. Open `/login` and `/forgot-password` briefly to show password visibility toggles, `"Remember for 30 days"`, `ACCOUNT_SETUP_INCOMPLETE` recovery, and the 3-step password reset flow.

## 2. Pre-KYC Gating & KYC Onboarding (0:55 – 1:55)
1. Land on `/dashboard` before KYC:
   - Point out the **Complete Onboarding** banner (`Not started`), empty states (`No Wallets yet`, `No activity yet`), centered **Notification** card, and **Run Now** disabled with `aria-disabled="true"` and its visible accessible reason.
2. Click **Start KYC** (`/onboarding/kyc`):
   - **Step 1 (Profile Basics)**: Select **Nigeria** and enter a mobile phone number (no Skip button, required by FR-03).
   - **Step 2 (Identity Verification)**: Path is derived automatically from the saved country (Nigeria BVN/NIN vs International upload). Enter the provider sandbox test ID and verify.
   - **Step 3 (Biometric Liveness)**: Review instructions, grant camera access, position inside the oval guide, take a shot, and submit. Show the **Identity Approved** modal (or **Verification Under Review** if `pending_review`) leading into the **Setup Checklist**.

## 3. Destinations (Wallets & Beneficiaries) (1:55 – 2:45)
1. Open `/destinations?tab=wallets`:
   - Click **Create Wallet** — enter Name, Category (from `GET /categories`), Accent Color (from `GET /wallets/accent-colors`), optional Target Amount, and optionally toggle **Create a split rule for this next**.
   - Open a Wallet detail (`/destinations/wallets/[id]`): show Available Balance, Total Allocated, Total Moved Back, non-interactive Goal Progress bar (labelled informational only), and **Move to Salary Account** (rejects `> availableBalance`, shows confirmation summary, reuses `Idempotency-Key` on retry).
2. Switch to **Beneficiaries** (`/destinations?tab=beneficiaries`):
   - Click **Add Beneficiary** — select a Nigerian bank, enter a 10-digit account number, show live server account-name resolution, and confirm saving creates no immediate transfer.
   - Toggle account number masking/reveal in the list and detail pages.

## 4. Split Rules, Sandbox Credit & Execution Detail (2:45 – 3:50)
1. Open `/split-rules`:
   - Show **Monthly Salary Baseline** (driven by real setup/confirmed income without fake defaults), segmented allocation bar with text legend, and `All / Active / Paused` tabs (no invented `Draft` status).
   - Create rules in priority `1–10` order (one rule per destination), showing live estimated amounts (`"Estimated, final amounts calculated by the server"`) and the **Review & Activate** confirmation step.
2. Trigger **Account Details -> Sandbox: Simulate salary**:
   - Simulate a credit below 50% of expected monthly salary to show the `salary_received` notification (`autoSplit: false`), inline alert banner, and **Run Now** manual review & execution.
   - Simulate a credit >= 50% (or click **Run Now** -> **Confirm & Run Split**) and open `/split-runs/[id]` to inspect `Salary Used` (`toWallets + toBeneficiaries`), `Funds at start`, `Fees`, `Remaining in Salary Account`, ordered `transactions[]` with Wallet/Beneficiary destination links and rule lookup, plus `View Receipt`.

## 5. Transactions, Exports, Settings & Accessibility (3:50 – 4:30)
1. Open `/transactions`:
   - Filter by type (`All / Wallets / Beneficiaries`), status (`Success / Pending / Failed / Retrying / Reversed`), search, and date range synced in the URL.
   - Click a row for **Transaction Details** and download a **PDF Receipt** (with embedded `NotoSans-Regular.ttf` for `₦` rendering) or **Export Statement CSV / PDF**.
2. Open `/settings` and `/notifications`:
   - Show locked legal name after KYC, expected salary day (`1–31`), email vs mandatory notification toggles, password change, and notification links (`View transaction` / `Run Now`).
   - Tab through a screen with the keyboard to demonstrate visible focus rings, skip link, Recharts **Show Table** toggle, and responsive `360px` layouts.
