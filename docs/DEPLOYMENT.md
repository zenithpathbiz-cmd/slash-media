# Deploying SLASH (Supabase + Vercel)

Use a **staging** project first; repeat the same steps for production.

## 1. Supabase

1. **Free a project slot or upgrade.** The free plan allows 2 active projects per owner.
   Pause an unused project, or move the organisation to Pro (about US$25/month), which is advisable for
   production anyway (daily backups, no auto-pause).
2. Create a project named `slash-staging`, region **South Asia (Mumbai) — ap-south-1**.
3. In **SQL Editor**, run these files in order:
   1. `supabase/migrations/20261230000100_core_schema.sql`
   2. `supabase/migrations/20261230000200_workflow_and_security.sql`
   3. `supabase/migrations/20261230000300_seed_config.sql` (languages, categories, Bihar districts, settings: no fake news)
   4. `supabase/migrations/20261230000400_storage_media.sql` (public `media` bucket for images)

   Or with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.
4. **Authentication → URL configuration**: set Site URL to your domain and add
   `https://<your-domain>/newsroom/auth/callback` to Redirect URLs.
5. **Authentication → Providers → Email**: keep "Confirm email" on. For real email delivery, add a custom SMTP
   provider (the built-in sender is rate-limited).
6. **Project Settings → API**: copy the Project URL and the **publishable** key.

## 2. First Super Admin (no default passwords)

1. Open `/newsroom/login`, choose **Join as reporter**, sign up with your own email, confirm it.
2. In the SQL Editor run:
   ```sql
   update public.profiles set role = 'super_admin' where email = 'you@example.com';
   ```
3. Sign in. Everyone else signs up the same way and you assign roles under **Users & roles**.
4. Turn on MFA for privileged accounts (Authentication → Multi-Factor) before launch.

## 3. Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, **Add New → Project**, import the repository (framework is detected as Next.js).
3. Environment variables (Production and Preview):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-domain>` (no trailing slash) |

4. Deploy. Add your domain under **Settings → Domains**, then update `NEXT_PUBLIC_SITE_URL` and the
   Supabase redirect URL to match.

## 4. After deploying

- Fill in the grievance officer details in `site_settings` (key `grievance_officer`). The Grievance and Contact pages read them.
- Submit `https://<domain>/sitemap.xml` and `/news-sitemap.xml` in Google Search Console.
- Run **Advisors → Security** in Supabase and fix anything it flags.
- Have privacy policy, terms and grievance text written and reviewed by a lawyer (those pages show a placeholder on purpose).

## Database tests

```bash
# with a local PostgreSQL 15+ superuser available
PGHOST=/tmp PGPORT=5432 ./supabase/test/run-local.sh
```
All lines must read `PASS`.
