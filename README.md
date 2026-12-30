# SLASH — Many Languages. One Voice.

Multilingual news portal and newsroom CMS for **SLASH Media Network**.
Technology partner: Zenithpath Business Consulting Pvt. Ltd.

This repository is the **MVP** (news portal + newsroom CMS) of the full SLASH specification.
See [`docs/ROADMAP.md`](docs/ROADMAP.md) for what is built and what comes next.

## What's in the MVP

**Public website** (`/hi`, `/bho`, `/mai`, `/mag`, `/anp`, `/bajjika`, `/en`, `/ur`)
- Eight independent language editions, Urdu in right-to-left layout; the reader's edition is remembered
- Homepage: breaking-news ticker, lead story, latest news, most read, district chips, category sections
- Article pages: byline, timestamps, reading time, cover image with credit, source attribution, corrections,
  font size and dark mode, WhatsApp/Facebook/X/Telegram sharing, links to the same story in other languages
- Category pages, all 38 Bihar district pages, multilingual search (full-text + typo-tolerant headline match)
- Citizen news tips with a reference number and status tracking; confidential option
- SEO: server-rendered pages, canonical + `hreflang`, NewsArticle / Breadcrumb / Organization structured data,
  XML sitemap, Google News sitemap (last 48 h), RSS per edition, robots.txt, Open Graph
- Mobile-first: bottom navigation, large touch targets, installable (web app manifest), cached pages (ISR)

**Newsroom CMS** (`/newsroom`)
- Email/password sign-in; new sign-ups get **no access** until an admin assigns a role
- 20 roles from the spec with an editable permission matrix (/newsroom/roles), per-language editor scope
- Two-step verification (authenticator app) required for publishing and admin roles; password reset; sign out everywhere
- Audit log viewer (/newsroom/audit) and brand style guide (/newsroom/brand)
- Workflow: Draft → Submitted → In review → Changes requested / Approved → Scheduled / Published → Unpublished / Archived
- Reporters cannot publish; District Bureau Chiefs can approve but not publish; every move is logged with a note
- Markdown editor with preview, image upload, local draft backup, SEO preview, quality checklist
- Version history with restore, public corrections, translation editions linked to the original
- Review queue, news-tip inbox, user & role management, view analytics (by day, story, language, district, byline)

**Security lives in the database** (Supabase Row Level Security + triggers), not just the UI.
The app never uses a service-role key. 25 automated database tests cover the rules
(`supabase/test/workflow_test.sql`), run in CI on every push.

## Tech stack

Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage, RLS) · Vercel

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm run dev                  # http://localhost:3000
```

## Set up Supabase and Vercel

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). In short:

1. Create a Supabase project (region **ap-south-1, Mumbai**) and run the four files in
   `supabase/migrations/` in order.
2. Sign up at `/newsroom/login`, then make yourself Super Admin with one SQL statement.
3. Import the repository into Vercel, add the three environment variables, deploy.

## Project layout

```
src/app/(site)/[lang]/       public website (one root layout per language, sets lang/dir)
src/app/(newsroom)/newsroom/ CMS (login, dashboard, articles, review, tips, users, analytics)
src/components/              site and newsroom components
src/lib/                     data access, i18n, roles, Supabase clients
src/proxy.ts                 language redirect + newsroom session refresh
supabase/migrations/         schema, workflow & security, seed configuration, storage
supabase/test/               database tests (run-local.sh)
docs/                        deployment, newsroom guide, roadmap
```

## Adding a language edition

Insert a row in `languages` (code = URL prefix, `hreflang`, `dir`), then add the code to `LANGS` in
`src/proxy.ts` and `DEFAULT_LANGUAGES` in `src/lib/i18n.ts`. Interface labels fall back to Hindi until
a native-speaking editor adds a dictionary in `src/lib/i18n.ts`.

> Interface labels for Bhojpuri, Maithili, Magahi, Angika and Bajjika currently use Hindi.
> Have each language desk supply native labels before launch.
