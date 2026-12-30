# SLASH roadmap: MVP vs full specification

## Phase 1 — Foundation: complete

See [`PHASE-1-REPORT.md`](PHASE-1-REPORT.md): 20 roles with an editable permission matrix, MFA for privileged roles,
password reset, audit log viewer, brand design system with self-hosted fonts, CI pipeline.

## Phase 2 — Public news portal: complete

See [`PHASE-2-REPORT.md`](PHASE-2-REPORT.md): homepage builder, 12 SLASH verticals, fact-check/video/gallery templates,
author, tag and archive pages, regional hierarchy to village level, filtered search, newsletter, redirects.

## Phase 3 — Editorial CMS: complete

See [`PHASE-3-REPORT.md`](PHASE-3-REPORT.md).

## Phase 4 — Reporter network: complete

See [`PHASE-4-REPORT.md`](PHASE-4-REPORT.md): applications, document verification, digital ID cards with QR verification,
reporter dashboard, offline field filing with interview recording, payments, tip assignment.

## Phase 5 — Commercial operations: complete

See [`PHASE-5-REPORT.md`](PHASE-5-REPORT.md): CRM pipeline and clients, ad manager with targeting and serving, advertiser self-service portal,
quotations / proforma / GST invoices, payments and receipts, expenses and finance dashboard.

## Built in this MVP

| Spec section | Status |
|---|---|
| 3 Multilingual architecture | 8 editions, URL prefixes, hreflang, RTL Urdu, preference cookie, linked translations, manual translation workflow |
| 4A/B/C/D Public site | Homepage, categories, 38 Bihar districts, article page, search, tips, institutional pages, 404/error pages |
| 5 Editorial CMS | 13 roles, full approval workflow, scheduling, revision history/restore, corrections, priority (breaking) |
| 6 Editor | Markdown editor with preview, images, captions/credits, slug editor, SEO preview, word count, checklist, draft recovery |
| 17 Analytics (basic) | Views by day, story, language, district, byline |
| 18 SEO | Sitemaps, news sitemap, RSS, structured data, canonical, Open Graph |
| 19 Search (basic) | Full-text + fuzzy headline, language filter, Unicode normalisation |
| 21 Citizen journalism | Tip form, reference ID, status tracking, confidential flag, editor inbox |
| 22 Database | Core tables, RLS, audit log, migrations, seed configuration |
| 26 Security (core) | RLS on every table, role escalation blocked, no service key in app, security headers |

## Next phases (suggested order)

1. **Launch hardening:** native UI labels for regional languages, web fonts (Noto Sans Devanagari / Nastaliq),
   Playwright end-to-end tests, MFA enforcement, rate limiting on tips (Cloudflare/Vercel firewall),
   Sentry error monitoring, legal pages reviewed by counsel.
2. **Reporter network (Phase 4):** onboarding application, ID verification, digital ID cards, assignments,
   deadlines, payments.
3. **Live blogs & push (Phase 6 part):** Supabase Realtime live updates, web push, newsletters.
4. **Commercial (Phase 5):** CRM, ad campaigns and placements, advertiser portal, GST invoices,
   Zoho Payments integration, finance dashboard.
5. **Membership & AI (Phase 6):** reader accounts, plans, paywall. *AI agents done — see [`AI-AGENTS.md`](AI-AGENTS.md).* Earlier plan: AI-assisted drafting tools
   (headlines, summaries, transcription), always human-approved.
6. **Website builder:** drag-and-drop homepage sections, vertical homepages (SLASH Ground, Local, FactCheck…).

## Needs external accounts / approvals

| Item | Needed from |
|---|---|
| Supabase Pro (backups, no pause) | Supabase billing |
| Domain + Cloudflare | Registrar, Cloudflare account |
| Transactional email (SMTP) | Provider such as Zoho ZeptoMail, Resend or SES |
| Google News / Discover | Publisher Center review (not guaranteed) |
| Google Ad Manager / AdSense | Publisher approval |
| Zoho Payments | Merchant account, API access |
| WhatsApp Business API | Meta Business verification |
| AI models (Vercel AI Gateway) | Enable AI Gateway + credits/budget on Vercel |
| Digital media compliance (IT Rules 2021 etc.) | Legal review before commercial launch |
