# PaySplit Demo Script (3–5 Minutes)

## 1. Landing & Authentication (0:00 – 0:50)
1. Open `/` — show the PaySplit hero, value proposition, and responsive layout.
2. Click **Get Started** (`/signup`):
   - Fill **First Name**, **Last Name**, **Email** and submit (3-step API signup).
   - Show **Email Verification** 6-digit OTP boxes (paste support, `resendAvailableInSeconds` countdown, 5-attempt limit note).
   - Show **Create Password** with live strength checklist and password confirmation match check.
   - Show the **Welcome to PaySplit** modal with **Continue to KYC** and **Go to Dashboard**.
3. Open `/login` and `/forgot-password` briefly to show password visibility toggle, `"Remember for 30 days"`, `ACCOUNT_SETUP_INCOMPLETE` recovery, and 3-step password reset.

## 2. Pre-KYC Gating & KYC Onboarding (0:50 – 1:50)
1. Land on `/dashboard` before KYC:
   - Point out the **Verification & Financial Eligibility** banner (`Not started`), empty states (`No Wallets yet`, `No activity yet`), and **Run Now** visibly **disabled** with the tooltip/reason.
2. Click **Start KYC** (`/onboarding/kyc`):
   - **Step 1 (Profile Basics)**: Select **Nigeria** and enter mobile phone number (country-validated, no Skip button).
   - **Step 2 (Identity Verification)**: Path is automatically derived from saved country (no redundant region prompt). Toggle between **BVN** and **NIN**, show `*565*0#` helper and TLS note, and `"Continue later"` option.
   - **Step 3 (Biometric Liveness)**: Show pre-camera instructions, camera permission prompt / live oval guide / retake & submit, and camera-denied fallback. Show that `Pending review` displays an amber pending state and **never** looks approved.

## 3. Wallets, Beneficiaries & Move to Salary Account (1:50 – 2:50)
1. Open `/destinations?tab=wallets`:
   - Click **Create Wallet** — show Name, Category (from `/categories`), Accent Color, optional Target Amount, and **"Save Wallet"** vs **"Save Wallet and Create Split Rule"**.
   - Open a Wallet detail (`/destinations/wallets/[id]`): show Available Balance, Total Allocated, Total Moved Back, non-interactive Goal Progress bar explicitly labelled *informational only*, and **Move to Salary Account** (amount validation rejecting > available balance, confirmation screen with source/destination/amount, and idempotency lock).
2. Switch to **Beneficiaries** tab (`/destinations?tab=beneficiaries`):
   - Click **Add Beneficiary** — select bank, enter 10 digits, show live account-name lookup confirmation, and note that saving never starts a transfer.
   - Show masked account numbers (`******4857`) with reveal toggle in list & detail views.

## 4. Split Rules, Review Step & Run Now (2:50 – 3:50)
1. Open `/split-rules`:
   - Show Monthly Salary Baseline, segmented allocation bar with text legend, and `All / Active / Paused` tabs.
   - Click **Add New Rule** — demonstrate priority stepper (`1–10`), disabled destinations that already have a rule (enforcing 1 rule per destination), percentage-of-original-salary helper, live estimated summary labelled *"Estimated, final amounts calculated by the server"*, and the **Review & Activate** confirmation step (disabled with reason if pre-KYC).
   - Show **Run Now** review modal (ordered active rules, `Skipped: Insufficient Funds` handling, `Idempotency-Key`), and open a Split Execution detail (`/split-runs/[id]`) distinguishing rule instructions from processed executions.

## 5. Transactions, Exports, Settings & Accessibility (3:50 – 4:30)
1. Open `/transactions`:
   - Filter by type, status (`Pending`, `Success`, `Failed`, `Retrying`, `Reversed`), destination, and date range (synced in URL).
   - Open a row for **Transaction Details** and download a **PDF Receipt** (`₦` rendered via embedded Noto Sans) or **CSV / PDF Statement**.
2. Open `/settings` and `/notifications`:
   - Show locked legal name post-KYC, expected salary day (`1–31`), mandatory vs optional notification preferences, password change, and `Sandbox: Simulate salary` in Account Details.
   - Tab through a page to demonstrate visible focus rings, skip link, and mobile (`360px`) card stacking.
