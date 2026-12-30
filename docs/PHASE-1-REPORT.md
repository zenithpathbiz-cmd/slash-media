# Phase 1 — Foundation: completion report

Date: 30 December 2026 · Live: https://slash-media.vercel.app · Repo: `zenithpathbiz-cmd/slash-media`

## Scope (from the SLASH specification, section 29)

| Phase 1 item | Status | Where |
|---|---|---|
| Project architecture | ✅ Done | Next.js 16 App Router + TypeScript + Tailwind 4; Supabase (Postgres, Auth, Storage, RLS); Vercel (Mumbai `bom1`) |
| GitHub repository | ✅ Done | `zenithpathbiz-cmd/slash-media`; every push to `main` deploys to production |
| CI/CD | ✅ Done | `.github/workflows/ci.yml`: lint, type-check, build, database tests on every push and pull request |
| Supabase database | ✅ Done | Project `slash-media` (ap-south-1, Mumbai); 6 migrations in `supabase/migrations/` |
| Authentication | ✅ Done | Email + password, email confirmation, forgot / reset password, session refresh, sign out of all devices |
| MFA for privileged accounts | ✅ Done | TOTP authenticator apps; required for Super Admin, Editor-in-Chief, Managing/News/Language Editors and Finance Manager; enforced in the database (no permissions until the session is verified) and in the app |
| Role permissions | ✅ Done | All 20 roles from the spec + Reader; 21 permissions; editable matrix at **/newsroom/roles**; every RLS policy and workflow rule reads the matrix |
| Audit trail | ✅ Done | Role/permission changes, user access changes and story moves logged; viewer at **/newsroom/audit** |
| Brand design system | ✅ Done | Tokens in `src/app/globals.css`; self-hosted Inter, Inter Tight, Noto Sans Devanagari, Noto Nastaliq Urdu; style guide at **/newsroom/brand**; `docs/BRAND.md` |

## Roles and default permissions

Super Admin (all, fixed) · Editor-in-Chief · Managing Editor · News Editor · Language Editor · State Bureau Chief ·
District Bureau Chief · Reporter · Stringer · Photojournalist · Video Journalist · Translator · Fact Checker ·
SEO Editor · Social Media Manager · Sales Manager · Advertisement Manager · Finance Manager · Moderator · Contributor · Reader.

Permissions: newsroom access; create / view all / edit any / review / approve / publish / unpublish / delete stories;
upload media; manage tips; view analytics; moderate comments; manage social; CRM; ads; finance; manage users;
view audit log; manage settings; manage roles.

Business permissions (CRM, ads, finance, comments, social) are seeded now so the matrix is complete; their screens
arrive in Phases 5–6.

## Tests

`supabase/test/workflow_test.sql`: 25 automated checks, all passing, including:
- reporters cannot publish, self-promote, see others' drafts, or edit after approval
- bureau chiefs approve but cannot publish or edit live stories
- language scope for editors; scheduled publishing; tips and view counts for the public
- **privileged roles get no permissions without MFA (aal2)**
- **the permission matrix drives enforcement** (granting publish to reporters lets them publish; removing it stops them)
- Super Admin permissions cannot be removed; non-admins cannot edit the matrix

Build: `next build` passes; ESLint and TypeScript clean.

## Not verifiable from the build environment

The authentication flows (sign-up email, MFA enrolment, password reset) depend on Supabase Auth and were reviewed
in code but must be clicked through once on the live site by the first Super Admin.

## Pending / next

- Native interface labels for Bhojpuri, Maithili, Magahi, Angika and Bajjika (from each language desk)
- Separate production Supabase project when moving to Supabase Pro (current project serves as staging + production;
  Vercel Preview deployments act as staging for the frontend)
- Custom SMTP for auth emails (Supabase's built-in sender is rate-limited)
- Phase 2 — Public news portal enhancements: homepage section manager, live blogs, search tuning, Core Web Vitals pass
