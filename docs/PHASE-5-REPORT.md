# SLASH — Phase 5 Report: Commercial Operations

**Status:** Complete · live at https://newsslash.in · DB migrations `1000_phase5_commercial` (applied in 5 parts) and `1010_ads_storage` applied live.

## What was built
| Spec item | Feature |
|---|---|
| CRM | `/newsroom/crm` — pipeline board (New → Contacted → Qualified → Proposal sent → Negotiation → Won/Lost) with deal values, win rate, follow-up reminders, 10 lead types, lead sources, sales executive assignment, conversation log (calls, WhatsApp, meetings, proposals), automatic stage-change history. Client accounts with GSTIN/PAN, billing address, place of supply, contact persons, consent for email/WhatsApp and unsubscribe, campaigns, invoices, outstanding balance, support tickets, portal logins. |
| Advertising management | `/newsroom/ads` — approval queue, campaign booking for clients, pricing models (fixed, CPM, CPC, sponsorship, sponsored content, annual), start/end dates, view and click caps, frequency cap per reader, targeting by language edition, district, category and device, creative review (approve/reject with reason), pause/resume/complete, daily performance and CSV report, editable rate card. |
| Ad serving | 8 placements live on the site: header leaderboard, homepage banner, native card, in-article (`{{ad}}` block), article box, mobile sticky bar, video and newsletter. Every ad is labelled “विज्ञापन / Advertisement”, links are `rel="sponsored"`, views are counted when half visible, clicks via `/go/ad/…`. Ads are not shown on sponsored stories. |
| Advertiser portal | `/advertiser` — self sign-up with business/GST details (auto-creates CRM client + lead), campaign creation with live price estimate from the rate card, creative upload (image/video/native text), submit for approval, pause/resume live campaigns, views/clicks/CTR by day, CSV report, quotation requests, invoices with PDF download, “I have paid” UTR reporting, support tickets, billing details and marketing consent. |
| Quotations & invoices | `/newsroom/finance/invoices` — quotation → proforma → GST tax invoice conversion, financial-year numbering (SL/QT/2026-27/0001, SL/INV/…, SL/RCPT/…), line items with SAC and GST rate, automatic CGST+SGST (same state) or IGST (other state), issued tax invoices locked, cancellation with reason, printable/PDF documents with bank and UPI details. |
| Payments | Finance records payments (UPI, bank, cheque, cash, card) with receipts; client-reported UTRs wait for confirmation; overpayment blocked; invoice status updates to partly paid / paid automatically; paid invoices cannot be cancelled. |
| Finance dashboard | `/newsroom/finance` — received / invoiced / expenses / reporter payouts this month, outstanding receivables, overdue invoices, payments waiting for confirmation, 12-month cash summary with net, revenue by source, expenses register, billing settings, CSV exports (invoices, payments, expenses, monthly summary). |

## Security
- Money stored as integer paise; every invoice, payment and expense change is written to the audit log.
- Advertisers see only their own account, campaigns, stats, invoices and tickets; they cannot set prices, approve campaigns or ads, confirm payments or change their account manager.
- Any change an advertiser makes to a creative sends it back for review.
- Finance roles need MFA; only `finance.manage` can issue numbered documents.
- Public ad functions return display fields only; impression/click counters cannot be written directly.
- CSV exports are protected against spreadsheet formula injection.

## Tests
Database suite: **81 PASS / 0 FAIL** (new T41–T52: advertiser signup, CRM privacy, campaign approval rules, cross-advertiser isolation, ad serving and targeting, impressions/clicks, GST maths, conversion and invoice locking, client UTR → finance confirmation, overpayment, expense privacy, monthly summary, cancellation rules, account-field protection). CI threshold raised to 81. Type check and lint clean.

## Needs your input before commercial launch
- **Billing settings:** legal name, GSTIN, address, bank and UPI (Finance → Billing settings). Tax invoices warn until filled.
- **Rate card:** prices are 0 (“price on request”) until set in Advertising → Rate card.
- **Online payment gateway** (Razorpay / Zoho Payments / Cashfree): needs a merchant account and API keys; today clients pay by UPI/bank and report the UTR.
- **Google AdSense / Ad Manager:** needs publisher approval; the slots can later fall back to AdSense.
- GST and SAC codes should be confirmed with your CA. This is an internal finance tool, not statutory accounting or GST filing.
