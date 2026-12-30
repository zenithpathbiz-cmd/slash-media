# Phase 2 — Public News Portal: completion report

Date: 30 December 2026 · Live: https://slash-media.vercel.app

## Scope (specification sections 3, 4, 18, 19)

| Item | Status | Where |
|---|---|---|
| Configurable homepage | ✅ | **/newsroom/homepage**: drag-and-drop (or ↑ ↓) section order, add / edit / hide / delete sections, titles in Hindi/English/Urdu, layout (grid, list, scroll strip, big + side) and story count; shared layout for all editions or a separate layout per edition |
| Homepage sections | ✅ | Lead stories, breaking ticker (last 24 h), trending topics, latest, most read (7 days), editor's picks, district links, category blocks, story-type blocks (SLASH Ground, Fact Check, Video, Opinion, Explainers), send-a-tip banner, newsletter |
| SLASH verticals | ✅ | 12 verticals with their own pages: `/hi/v/ground`, `/v/factcheck`, `/v/local`, `/v/talks`, … and an index at `/hi/verticals` |
| Category management | ✅ | **/newsroom/settings/categories**: add, rename (per language), reorder, nest, hide |
| Regional hierarchy | ✅ | **/newsroom/settings/locations**: Country → State → District → Subdivision → Block → Panchayat → Village; block/village pages at `/hi/district/west-champaran/<place>`; stories tagged to a village also appear on its block and district pages |
| Article templates | ✅ | Fact-check (claim, claimant, verdict card + Google ClaimReview data), opinion disclaimer, YouTube video (privacy-enhanced embed), photo gallery with captions and credits, interview/explainer/photo story/video/podcast/documentary types |
| Article page extras | ✅ | Author profile link, tags, save story (on this device), linked editions in other languages, corrections, report an error |
| Author pages | ✅ | `/hi/author/<name>` with bio, role and all their stories; Person structured data |
| Tag pages and trending | ✅ | `/hi/tag/<tag>`; trending topics from the last 3 days weighted by readership |
| Archive | ✅ | `/hi/archive?date=YYYY-MM-DD` with previous/next day |
| Search | ✅ | Filters for category, district (includes blocks/villages), date range and all languages; trending suggestions |
| Newsletter | ✅ | Sign-up in footer and as a homepage section; consent recorded; subscriber list and CSV export at **/newsroom/subscribers**; unsubscribe link page |
| SEO | ✅ | Image sitemap (cover images), vertical pages in sitemap, automatic 301 redirects when a published story's URL changes, ClaimReview and Person structured data |
| Language suggestion | ✅ | First visit to `/` opens the edition matching the browser's language (Bhojpuri, Maithili, Magahi, Angika, Bajjika, Hindi, English, Urdu) |
| Institutional pages | ✅ | Added Mission, Team, Fact-check Policy, Sponsorship Disclosure, Accessibility, Become a Reporter, Write for Us, Careers, Advertise; Ownership, Cookies and Copyright await legal text |

## Tests

33 automated database checks pass (25 from Phase 1 + 8 new): public can read sections/verticals but not change them;
reporters cannot set Editor's Pick; renaming a published story creates a working redirect; newsletter validates emails,
is idempotent and hidden from the public; author cards expose no email or phone; the Bihar location tree resolves;
filtered search works.

All public pages were rendered against a test database with sample stories (homepage sections, verticals, tags,
district and block pages, author page, archive, search with filters, fact-check story, sitemap): all returned 200.

## Needs an external service

- Newsletter **sending** and double opt-in confirmation need an email provider (e.g. Zoho ZeptoMail, Resend, Amazon SES).
  Sign-ups are stored as "pending" until then.
- E-paper, events and membership pages belong to later phases.

## Next: Phase 3 — Editorial CMS

Editorial calendar and assignments, internal comments, version compare, embargoes, block editor upgrades
(tables, timelines, polls, embeds), translation management view and media library.
