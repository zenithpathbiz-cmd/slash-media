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
   - Local or another host: create a key in Vercel → AI Gateway → API keys and set `AI_GATEWAY_API_KEY`.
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

## Not included yet

- Automatic posting to Facebook/X/WhatsApp (needs Meta Business verification and the WhatsApp Business API) —
  the Growth Agent prepares the text; posting is manual for now.
- Audio/video generation (text-to-speech, video rendering) — the agent writes scripts; voice and video are produced by the team.
- Scheduled trend scans by e-mail / notifications — needs a cron job with a server key; currently run on demand.
