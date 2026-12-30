# SLASH AI agents

Four AI agents work inside the newsroom CMS. Each one does several jobs. **Agents only suggest**: they create
drafts or fill in SEO fields, and every story still goes through the normal review → approve → publish workflow.

| Agent | Where | Tasks |
|---|---|---|
| 📡 **Newsroom Agent** (न्यूज़रूम एजेंट) | AI Desk + story page | **Trend & source scan**: reads the last 48 h of public news feeds for a district/topic plus our own recent stories, then suggests uncovered stories with first reporting steps · **Notes → full story**: rough notes, WhatsApp text or voice transcript (any language, Hinglish) to a structured draft, with a "verify" checklist posted as an internal comment · **Headlines & SEO**: 5 headline options, SEO title/description, tags, search keywords; one-click apply |
| 🎙️ **Language & Media Agent** (भाषा और मीडिया एजेंट) | story page | **Translate**: natural rewrite into any of the 8 editions, created as a linked draft in the same translation group, translator notes as a comment · **Reel / YouTube script**: scene-by-scene script, on-screen text, title, description, hashtags, thumbnail text · **Voice bulletin**: spoken script for audio / WhatsApp voice notes |
| 🛡️ **Editor Agent** (संपादक एजेंट) | story page | **Fact-check & legal risk**: every claim with attribution status, legal flags (defamation, BNS 72 / POCSO identity, communal, contempt, MCC), balance check, recommendation and a ready note to the reporter · **Copy edit**: original → suggestion list (matras, nuqta, grammar, style) |
| 📈 **Growth Agent** (ग्रोथ एजेंट) | story page + AI Desk | **Social & WhatsApp pack**: Facebook, X, Instagram, WhatsApp channel, push notification · **Readership & ads report**: reads analytics (views by day, edition, district, type; districts with no stories) and gives recommendations and ad-slot opportunities (needs *View analytics*) · **Local advertiser copy**: sponsored post, banner lines, WhatsApp sales pitch, ASCI notes (needs *Manage advertisements* or *Manage CRM*) |

Open **Newsroom → AI Desk** (`/newsroom/ai`) or a story → **🤖 AI agents for this story**.

## Setup (one time)

1. **Database**: run the new migration `supabase/migrations/20261231000100_ai_agents.sql` in the Supabase SQL editor
   (or `supabase db push`). It adds the `ai.use` / `ai.manage` permissions, the `ai_runs` log and the `ai_quota()` limit.
2. **AI connection**: the code calls models through **Vercel AI Gateway**.
   - On Vercel: Project → **AI Gateway** → enable it and add credits / a payment method. No API key is needed; the
     deployment's OIDC token is used automatically.
   - **Hostinger (current host) / local / any other host**: create a key in Vercel → AI Gateway → API keys and set
     `AI_GATEWAY_API_KEY` in Hostinger → Website → Node.js → Environment variables.
3. **Redeploy**. The AI Desk shows a yellow notice while AI is not connected.

## Models and cost

| Tier | Default model | Used for |
|---|---|---|
| smart | `anthropic/claude-sonnet-5` | Notes → story, translation, fact-check, copy edit (quality matters most) |
| fast | `google/gemini-3.5-flash` | Trend scan, headlines/SEO, scripts, bulletins, social, reports, ad copy (cheap, quick) |

Each tier falls back to the other if a provider is down. Change models with `AI_MODEL_SMART` / `AI_MODEL_FAST`
(any AI Gateway model id). Exact cost per request: Vercel → AI Gateway → Logs. Tokens per agent for the last 30 days
are on the AI Desk for users with *Manage AI agents*. Set a monthly budget in AI Gateway too.

## Security and control

- Agents run on the server **with the signed-in user's own session**, so Row Level Security still decides which stories
  they can read or write. No service-role key is used.
- Confidential sources and all source contact details are never sent to the model.
- Permissions are in the role matrix: **Use AI agents** (`ai.use`) is on for newsroom and sales roles;
  **Manage AI agents** (`ai.manage`, see every run and usage) for Super Admin, Editor-in-Chief, Managing Editor.
  Untick them in *Roles & permissions* to change who may use AI.
- Limits per user: 40 runs/hour and 200/day by default. Change with SQL:
  `update site_settings set value='{"per_hour":60,"per_day":300}' where key='ai_limits';`
- Every run is logged in `ai_runs` (who, task, model, tokens, output, applied or not). Output can't be edited afterwards.
- All prompts share house rules (no invented facts or quotes, attribution, survivor/minor identity protection,
  no communal framing, political neutrality). See `src/lib/ai/agents.ts`.

## Code map

| File | What |
|---|---|
| `src/lib/ai/catalog.ts` | Agents, tasks, form fields, permissions (shared with the browser) |
| `src/lib/ai/agents.ts` | House rules, prompt and output schema for each task |
| `src/lib/ai/context.ts` | Loads the story, news feeds (trend scan) and analytics (report) |
| `src/lib/ai/models.ts` | Model tiers and fallback |
| `src/app/(newsroom)/newsroom/(app)/ai/actions.ts` | `runAgentTask` + apply actions (SEO, draft, translation) |
| `src/app/(newsroom)/newsroom/(app)/ai/page.tsx` | AI Desk |
| `src/components/newsroom/AgentPanel.tsx` | Agent tabs, task forms, result viewer, apply buttons |

**Add a task**: add it to `TASKS` in `catalog.ts` and to `TASK_DEFS` in `agents.ts` (schema + prompt). It appears
in the UI automatically.

## Not included yet (first four agents)

- Automatic posting to Facebook/X/WhatsApp (needs Meta Business verification and the WhatsApp Business API) —
  the Growth Agent prepares the text; posting is manual for now.
- Audio/video generation (text-to-speech, video rendering) — the agent writes scripts; voice and video are produced by the team.
- Scheduled trend scans for the Newsroom Agent (the News Outsource Agent below does run on a schedule).

---

# 5th agent: 📰 News Outsource Agent (Master AI Desk)

Picks India and international news from feeds in **any language**, reads the source pages, cross-checks them,
writes an **original** story in SLASH style in the main edition, creates the other editions, and **publishes it
itself only when every safety gate passes**. Everything else lands in the normal review queue with a report.

## How one run works

1. **Collect**: the RSS feeds in the settings + Google News searches for each topic (Hindi and English), last 24–36 h.
   Every link is stored in `outsource_items` so the same item is never used twice.
2. **Pick** (fast model): groups items about the same event across sources and languages, skips what SLASH already
   covered, gossip and promotions, scores importance for Bihar readers.
3. **Read**: opens up to 4 source pages from different publishers and keeps only the article paragraphs (no images).
4. **Write** (smart model): original story, every fact attributed ("BBC के अनुसार…"), conflicts between sources shown,
   sources listed at the end. No copied sentences.
5. **Verify** (a second, separate smart-model call): compares the draft with the source texts sentence by sentence —
   unsupported claims, copied passages, legal flags, rumour, sensitive topic, risk level, verdict.
6. **Gates** — auto-publish only if *all* pass, otherwise the story goes to review (or is dropped if rejected):
   mode is `auto` · verdict `publish` · risk `low` · no unsupported claim · no copied text · no legal flag ·
   not rumour · not on the never-auto-publish list · enough independent sources (default 2; a government/UN source
   counts as two) · writer confidence ≥ 0.7.
7. **Save**: story (byline "SLASH AI Desk", label "AI-assisted" shown to readers, sources in `article_sources`,
   full verification report in `articles.ai_verification`, gate results as an internal comment) → other editions in the
   same translation group with the same status.

## Database safety locks (cannot be bypassed from the app)

The bot runs as its own account with role **AI News Desk (bot)** (`ai_desk`). A database trigger makes sure it:
can only create/change its own stories · always carries the AI label · can never feature, mark breaking or publish
sponsored content · **cannot publish at all unless the mode is "auto"** · cannot publish more than the daily cap
(every edition counts). People cannot fake the AI label or edit a verification report. Tests: `T32*`.

## Setup

1. Run migration `supabase/migrations/20261231000200_ai_outsource.sql` (after `…000100_ai_agents.sql`).
2. **Bot account**: create a new user in Supabase → Authentication → Add user (e.g. `aidesk@your-domain`, strong
   password, auto-confirm). In Newsroom → Users give it the role **AI News Desk (bot)**. Never use it as a person.
3. Hosting environment variables (Hostinger: Website → Node.js → Environment variables; Vercel: Settings →
   Environment Variables): `AI_DESK_EMAIL`, `AI_DESK_PASSWORD`, `CRON_SECRET` (random, 32+ chars), `AI_GATEWAY_API_KEY`. Rebuild.
4. **Schedule**: the GitHub Action `.github/workflows/news-desk.yml` starts a run every 30 minutes: add repository
   secrets `SITE_URL` (`https://newsslash.in`) and `CRON_SECRET` (GitHub → Settings → Secrets and variables → Actions).
   The site answers at once and the run continues on the server (Cloudflare closes requests after 100 s).
   `vercel.json` also has a daily Vercel Cron for a Vercel deployment.
5. Newsroom → **AI Desk → News Outsource Agent**: check the feed list, languages and limits. Start with
   **"Write drafts, editors publish"** for a week, read what it writes, then switch to **Auto-publish**.
   *Run the desk now* runs it on demand.

## Cost guide

Per story: 1 pick share + 1 write + 1 verify + 1 per extra edition. With Hindi + English and 3 stories per run every
30 minutes that is up to ~300 smart-model calls a day — set `stories_per_run`, the number of editions, and an
AI Gateway budget to control spend.

## Legal note

SLASH is the publisher of everything the desk publishes (IT Rules 2021 code of ethics, defamation, copyright).
The desk rewrites and attributes rather than copying, and never copies images, but an editor should still check
the AI-published list every day. Corrections and retractions work as for any story.
