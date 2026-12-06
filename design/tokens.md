# Design tokens and screen notes

Source frames: Landing, Authentication, Dashboard, Split Rules, My Wallet (Destinations), Transactions, KYC. All frames are desktop only.
Exact value: primary blue #33A7F5. Everything marked (est) was estimated from screenshots. Measure against the PNGs when precision matters and log differences in DECISIONS.md.

## Colors
primary: #33A7F5 (exact; Confirm, Create Wallet, Add New Rule, Export Statement CSV, active nav underline)
primary-text-safe: #1479C8 (est; blue text, links and blue amounts on white, 4.5:1)
on-primary: #0A0A0A (dark label on #33A7F5, white on it is only 2.6:1)
ink / black: #0F0F10 (est; active pagination, selected tab pill, Beneficiaries chart series, Get Started on light variant)
page background: #F8FAFC (est)
surface: #FFFFFF
hero banner (dashboard, auth backdrop): near-black navy gradient #0A0F1A to #0E2A4A (est)
kpi card tint: light blue gradient #EAF4FF to #FFFFFF (est)
text-primary: #111111 (est)
text-secondary: #6B7280 (est, 4.8:1 on white, ok)
text-placeholder: #9CA3AF (est, fails 4.5:1, use #6B7280 for placeholders and helper text)
border: #E5E7EB (est)
success text: #15803D on pill #DCFCE7 (design uses lighter green, darken for contrast)
credit amount (salary in): #15803D
error / debit to beneficiary: #DC2626 (est)
wallet allocation amount: #1479C8 (design uses #33A7F5)
fund status "Unavailable" badge: red text on light red pill (est #DC2626 on #FEE2E2)
wallet accent cards (est): green #EAFBEF, orange-red #FDECE8, purple #F1E8FD, with matching icon colors
chart: Wallets series #33A7F5, Beneficiaries series #0F0F10, grid dashed #E5E7EB
rule allocation bar segments: blue, cyan #35E0E6, black hatched, navy #0B3C6E, royal blue #1B3FA8, light-blue hatched, remainder #E5E7EB
pending, retrying, reversed, failed badge colors: not in the design, define them and log in DECISIONS.md

## Typography
font-family: Inter only, fallback system-ui, sans-serif.
landing hero headline: Arimo, regular 400 (exception to Inter-only). All other text on all pages is Inter.
No other font on screen.
weights used: 400 regular, 500 medium, 600 semibold (add 300 only if the hero heading is light)
page title: size / weight / line-height
hero greeting: size / weight / line-height
kpi value: size / weight / line-height
card title: size / weight / line-height
table header: size / weight / line-height
table cell: size / weight / line-height
badge: size / weight
button: size / weight
input and label: size / weight

Note: PDF receipts and statements use an embedded font so the ₦ symbol renders. That is the only exception.

## Radius
button: 8px (est)
input: 8px (est)
card and panel: 16px (est)
modal: 16px (est)
badge/pill: 999px
OTP box: 8px

## Spacing
base unit: 4px (est)
card padding: 16 to 24px (est)
modal padding: 24px (est)
gap between cards: 12 to 16px (est)
max content width: about 1200px centered (est)

## Layout and components seen
top nav: logo, tabs (Dashboard, Transactions, Destination, Split Rules), search icon, bell icon, avatar button "Paul". Active tab has blue underline.
profile popover: name, "Tier 1", account number with copy, account name, bank "Providus Bank / PaySplit", Log Out, View Profile.
sign-out confirm dialog: Cancel, Sign out.
dashboard: dark hero with greeting, rotating notification card, Export and Create Wallet buttons. KPI cards: Salary Account Balance (eye toggle, masked account, View Account Details), Split Allocation, Total in Wallets, Expected Next Split Run with Fund Status badge. Chart "Salary Allocation & Split Cash Flow" with date range select. Salary Partition donut (remaining, Wallets, Beneficiaries). Recent Activity & Splits table with search and All/Wallets/Beneficiaries tabs. Wallets list.
dashboard empty state: zeros, "Complete Onboarding" banner, "No wallet yet" with Create Wallet, "No activity yet".
onboarding modal: "Complete your account setup", percent donut, steps Signup Account (Done), Complete KYC (Start), Setup Checklist (Start).
split rules page: baseline salary, total allocated, remainder, segmented progress bar with legend, table (Rule Name, Destination, Method, Date Created, Allocated This Month, Action icons), search, All/Active/Paused tabs.
create rule modal: Rule Name, Priority select (default 10), destination type radio cards (Move to Wallet, Send to Beneficiary), destination select showing current balance, method toggle (Fix Amount, Percentage), value input, Activate Split Rule button. The frame is annotated "complete version" with a vertical arrow, so the modal may be taller than shown.
destinations: Wallets / Beneficiary tabs. Wallet cards with category, balance, target progress, percent, created date, View wallet. All Wallet Activity table with All / Money in / Money out tabs and pagination.
create wallet modal: Wallet Name, Category, Budget Target Amount, Accent Color, "No Targeted Amount" checkbox, buttons Save and Create Rule.
wallet detail: back, Edit Wallet, Move; cards Available Balance, Total Allocated, Total Moved back, Goal Progress Target; Linked Rule with method/value, last modified, Reconfigure Rule; Wallet Transaction History (All / Allocated / Moved).
beneficiary list: table (Recipient, Bank, masked account, Category, Next split, actions eye/edit/delete), tabs All/Active/Paused.
add beneficiary modal: Bank Name, Account Number (10 digits), lookup result line with green check, Category, narration, Save and Create Rule.
beneficiary detail: Total Allocated, Linked Rule with Reconfigure Rule, account details with copy, Transfer History with per-row download icon.
transactions: Export Statement CSV button, search, All/Wallet/Beneficiary tabs, table (Reference, Destination, Category, Date, Status, Amount), pagination. Detail panel: Total Disbursed Amount, status, recipient, destination type, timestamp, settlement reference, Export.
amount colors: green for money in, blue for wallet allocation, red for beneficiary transfer. Keep the +/- sign so color is not the only cue.

## Design vs PRD gaps (follow PRD and API, log in DECISIONS.md)
- Sign up has no password or confirm password fields, and says "Email or phone number". PRD requires email, password, confirm password.
- Design says "vaults" and "Destination". PRD says Wallets and Beneficiaries. Keep "Destinations" as the nav label, use Wallet/Beneficiary elsewhere.
- Rules table has no Priority column, no Status column, and no Draft filter. PRD requires priority order, status, and All/Active/Paused/Draft.
- Create rule modal activates directly. PRD requires a review step with explicit confirmation, and draft saving. Add both.
- Fix Amount typo, use "Fixed amount".
- Rule uniqueness: PRD allows one rule per destination, so the destination dropdown must disable destinations that already have a rule and route to Reconfigure Rule.
- Wallet and Beneficiary modal buttons say "Save" and "Create Rule". PRD names them "Save Wallet / Save Beneficiary" and "Save and Create Split Rule". Keep the two-button pattern with clearer labels.
- Wallet form has Accent Color and no Description. PRD has Description and no color. Check the API for both.
- Beneficiary form has no Beneficiary name field. PRD requires one.
- Category lists differ from the PRD (design shows Food & Drinks, Emergency on a beneficiary). Use API enums.
- Beneficiary detail shows the full account number. PRD says masked by default with reveal.
- Target progress is drawn like a slider with a thumb. Build it as a non-interactive progressbar.
- Transactions: only CSV export, PRD also needs PDF. Filters are three tabs, PRD also needs status and date range filters. Only "Success" status is designed, add Pending, Failed, Retrying, Reversed.
- Transaction detail lacks fees, source, failure reason, related rule or execution, provider reference. Add them, plus a Receipt download.
- Mock numbers are inconsistent (for example 15% shown as ₦37,500 on an ₦850,000 salary). Do not derive logic from them. Percentages are of the original confirmed salary.
- Not designed yet: Run Now review and result, split execution history and detail, Move to Salary Account flow, expected salary date setting, Settings, notification preferences and notifications list, password reset, rule edit/pause/resume/delete confirmations, KYC steps, all mobile and tablet layouts, admin.

## Accessibility notes from the design
- Light gray text, 10px badges and green-on-light-green pills likely fail 4.5:1. Use the darker values above.
- Blue #33A7F5 text on white fails. White text on the blue button fails.
- Rule bar segments use hatching and color only. Provide a text legend with amounts (the legend exists), and do not rely on color alone.
- Icon-only buttons (view, edit, delete, copy, eye, bell, search) need accessible names. Targets must be at least 24x24px.
- Modals need focus trap and focus return. Table rows that open details need keyboard activation.

## KYC flow (page "Complete KYC", breadcrumb Dashboard / Onboarding)
layout: left stepper panel (Profile Basics, Identity Verification, Biometrics Liveness) plus a right card with "Previous" and "Skip step" links at the top. Stepper states: done is black check, current is blue, upcoming is gray outline.
step 1 Profile Basics: Country select (Nigeria), Mobile Phone Number with country code select (+234), Continue button.
step 2 Identity, Nigeria: radio cards "Nigeria Identity (BVN + NIN)" and "International ID (Passport / Driver's License)", method toggle "Bank Verification Number (BVN)" / "National ID (NIN)", number input, helper text about dialing *565*0# to find the BVN and encryption note, Verify BVN button.
step 2b code entry: "Verify BVN" with a row of single-digit code boxes (frame is dimmed, only partly visible).
step 2 Identity, International: method toggle Passport / Driver's License, upload dropzone ("Click to upload or drag and drop, PNG, JPG up to 5MB"), Submit for verification button.
step 3 Liveness: "Biometric Liveness Verification", camera preview with oval face guide, caption "Position your face inside the oval", Take shot button.
success modal: "Identity Approved", message says BVN and liveness check authenticated by the provider, button "Continue to Setup Checklist".
top nav on these frames says Dashboard, Transactions, My Wallet, Split Rules. Other frames say Destination instead of My Wallet. Pick one label and log it.

## KYC design vs PRD gaps (PRD and API win, log in DECISIONS.md)
- Skip step appears on every step. Country and phone are required (FR-03), so Skip must not appear on Profile Basics. Skipping identity or liveness is allowed only as "continue later": status stays Not started or In progress and restricted actions stay blocked.
- Step 1 already collects Country, but step 2 asks for the region again. Derive the path from the saved country and do not ask twice (WCAG 3.3.7 redundant entry). Show International ID fields only when the country is not Nigeria.
- Step 1 mentions default currency but has no currency field.
- The success modal says "Identity Approved" with BVN hardcoded. It must be driven by the API status, name the method actually used, and never show Approved while the status is Pending review.
- Missing states: code invalid or expired and resend, Pending review, Action required, Rejected, Re-verification required, provider unavailable, upload too large or wrong type, retry.
- Liveness goes straight to a camera view. PRD requires clear instructions before starting, a camera permission request, a permission-denied state, and retry. Check the API for how liveness is submitted (photo upload, provider session or redirect) before building.
- International path only shows document upload. PRD says fields depend on jurisdiction (legal name, date of birth, address, document details). Render the fields the API returns.
- Helper text "We'll use this number for verification and messages about your account" repeats on every step, but only fits step 1. Use step-specific copy.
- Account tier shown in the profile popover (Tier 1) and the onboarding modal mention upgrading to Tier 2. Check whether the API exposes tiers or limits.

## KYC accessibility notes
- The upload dropzone needs a real keyboard-focusable file input and a button alternative to drag and drop (WCAG 2.5.7).
- Stepper progress must not rely on color. Use text and aria-current="step".
- Camera step needs a text description, live status announcements, and a fallback if no camera is available.
- Code boxes need one labelled group, paste support, and auto-advance that does not trap focus.
