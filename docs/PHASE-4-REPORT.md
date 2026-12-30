# SLASH — Phase 4 Report: Reporter Network

**Status:** Complete · deployed to https://slash-media.vercel.app · DB migrations `0900_phase4_reporters` and `0910_reporter_storage` applied live.

## What was built
| Spec item | Feature |
|---|---|
| Reporter registration | `/newsroom/apply` — mobile application form: profile, phone, address, home district + other districts covered, languages, role wanted (reporter / stringer / photojournalist / video journalist / contributor), experience, work links, ID type + last 4 characters, 18+ declaration, reporter agreement (v1-2026-12). Drafts save; "needs more info" reopens the form. |
| Verification | Private `reporter-docs` bucket for ID front/back, photo, address proof. `/newsroom/reporters` desk: queue by status, 10-minute signed links to documents, **Approve & issue card / Ask for more info / Reject** (note required). Approval grants a field role only, sets languages + coverage, assigns a reporter code (SLASH-0002 …). |
| Digital ID card | `/newsroom/id-card` — printable press card with photo, ID number, area, languages, validity and a **QR code**. Public `/verify/<code>` page shows valid / expired / revoked / suspended. Desk can renew (6/12/24 months) or revoke; reporters can request renewal; "expiring in 30 days" list. |
| Reporter dashboard | Dashboard "My reporting desk": stories submitted, approved/live, sent back, readers, earnings paid and pending, ID card status, assigned tips, latest editor feedback. |
| Field reporting | `/newsroom/file` — phone-first filing: headline, story, language, district, dateline, link to assignment, photos and video from the camera, **record interviews in the browser**, sources (confidential flag), **⚡ urgent** (alerts editors). **Works offline**: draft auto-saves on the phone and an outbox sends stories when the connection returns. |
| Payments | `/newsroom/payments` — reporters claim reimbursements / story fees with a receipt photo; finance approves, rejects (reason required) and marks paid with method + UTR/transaction number. Finance can add story fees and bonuses. Every decision is audited and notified. |
| Assignments | Field filing can link a story to an assignment and marks it *filed*. |
| News tip management | Tip types (news, civic issue, investigation idea, correction, other) on the public form; desk filters by type, sets priority, **assigns tips to staff** (notified) and **turns a tip into an assignment** in one click. Reporters see "Tips assigned to me" — without the tipster's identity when it is confidential. |

## Security & privacy
- Only the last 4 characters of an ID number are stored; documents are in a private bucket readable only by the applicant and the verification desk (finance sees receipts only).
- The desk can grant only field roles — never editor or admin roles — and cannot review its own application or renew its own card.
- Reporters cannot approve or edit their own claims after submission; paid payments are final; nobody can approve a payment to themselves.
- Applicants cannot change review fields or status beyond submit/withdraw.
- Public verification returns only what is printed on the card.
- No location tracking: coverage area is declared by the reporter, never monitored. Microphone/camera are allowed only for the newsroom's own pages.

## Tests
Database suite: **60 PASS / 0 FAIL** (new T31–T40: submit rules, self-approval blocks, editor without permission sees no applications or documents, field-role-only approval, QR verification valid → revoked, claim/approve/pay rules, payment privacy between reporters, tip → assignment hides confidential contact). CI threshold raised to 60. Lint, type check and production build clean.

## Not included (needs external services or a decision)
- Automatic UPI/bank payouts (needs a payment gateway such as Zoho Payments / RazorpayX). Payouts are recorded manually with the transaction reference.
- Aadhaar e-KYC / DigiLocker verification (needs a licensed KYC provider). Verification is a human check of uploaded documents.
- Bank account details are not stored; finance records only the method and reference of each payout.
- SMS/WhatsApp alerts (in-app notifications only for now).
- A closed (rejected/withdrawn) application cannot be reopened by the applicant; an admin can change their role from Users.
