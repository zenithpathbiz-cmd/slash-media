# SLASH — Phase 3 Report: Editorial CMS

**Status:** Complete · deployed to https://slash-media.vercel.app · DB migration `0800_phase3_newsroom` applied live.

## What was built
| Area | Feature |
|---|---|
| Planning | **Assignments** (brief, deadline, priority, assignee, status flow open → accepted → in progress → filed → done) and an **editorial calendar** (deadlines + scheduled stories) |
| Alerts | **In-app notifications**: story status changes, new assignments, comments; **urgent / breaking stories escalate** to every publisher of that language |
| Editor | **Story blocks**: table, quote, timeline, poll, related story, embed, audio, YouTube, image, source, ad slot; desktop/mobile preview |
| Editor | **7 templates** (news, breaking, ground report, fact-check, interview, explainer, opinion) |
| Editor | **Duplicate warning** (similar headlines in the last 30 days), **internal link suggestions** |
| Control | **Priority** (normal/high/urgent), **embargo** (cannot publish early), **retraction** with a public note and banner |
| Review | **Version compare** (word diff), **internal comments** (resolve), **source register** (confidential sources visible only to the author and reviewers) |
| Media | **Media library**: licence, credit, rights notes, tags, SHA-256 de-duplication, picker inside the editor |
| Desk | **Translation desk** (which stories still need a version in each language), **bulk actions** on the story list |

## Security
- Every new table has RLS; anon has no access to newsroom tables.
- Notifications are created only by server triggers (`notify()` is not callable by users).
- Poll votes go only through `vote_poll()` (one vote per device key).
- Embargo and retraction rules are enforced in the database, not only in the UI.

## Tests
Database suite: **45 PASS / 0 FAIL** (T24–T30 cover embargo, retraction rights, assignments, confidential sources, polls, notifications). CI threshold raised to 45. Lint, type check and production build are clean.

## Next (Phase 4 suggestion)
CRM / reader accounts, ad manager, AI assist (draft summaries and translations — human approval required, no auto-publish).
