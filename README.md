# Pehchaan

A website builder for small Indian shop owners who don't use computers much. Pehchaan asks the questions, in Hindi or English, and the owner answers by speaking, typing or tapping. About 10 minutes later they have a published website, a QR code for the counter and a WhatsApp message to share it. After that, they keep the site current by telling a dashboard what changed ("closed on Sunday", "kaju katli is now ₹1,200").

*Pehchaan* (पहचान) means identity, or being recognised.

**Live:** https://pehchaan.apoorvm.com

## Try it

Nothing to install. Open the link above.

- **Look at the demo shop.** The home page links to all three views of Meera Sweets, a made-up sweet shop in Jaipur: the finished website, the owner's dashboard and the three designs the owner chose from. You can change anything in the demo. It goes back to the seeded shop on its own after 30 minutes without changes, and the dashboard has a "reset it" link.
- **Make your own website.** Press "Make my website". Log in with any 10-digit Indian mobile number. No SMS is sent: the code is **1234**.
- **Talk to the dashboard.** On a dashboard, press "Ask me to change something" and say or type a change. It shows what it understood and asks you to confirm. Then it clicks through the real screens so you can watch the change being made.

Voice works best in Chrome. With a Sarvam key on the server, speech goes through Sarvam. Without one, the browser's own speech recognition and voices are used.

## What the owner goes through

| Step | What happens | Why it's built this way |
|---|---|---|
| 1. Basics | Shop name, owner name, type of business, phone, address. **Typed.** | Speech recognition gets names and phone numbers wrong, and a wrong phone number on a shop's website costs real customers. So the facts that must be exact are typed once, carefully. |
| 2. Talk | A short interview by voice, chat or taps: the shop's story, customers, what makes it different, services, hours, what customers say, tone. | Code owns the list of things to find out and decides when the interview is done (10 turns at most). Gemini only pulls answers out of what the owner said and words the next question. Hours always use a week-grid picker, because hours are the most common thing to mishear. |
| 3. Menu | A photo of the menu card or rate board, a link (IndiaMART, Justdial, Zomato) or just saying the items. Everything lands in one editable list. | Owners already have their prices written down somewhere. Reading those is easier than answering price questions one at a time. |
| 4. Look | Tap the sites you like from a library of real websites, share your own examples, or describe it ("maroon and gold, like a wedding card"). | Most owners can't name a style, but they can point at one. Library sites carry traits computed beforehand (palette, type mood, density), and code finds what the liked ones share. The AI uses those traits as inspiration and never copies a layout. |
| 5. Three designs | Three different whole websites, side by side. Start from one, then "Change this" on any section to swap in a version from another design. | Choosing is easier than describing. The three designs differ on purpose, along the axes the owner's likes disagreed on. |
| 6. Review | Code checks and fixes, then an AI pass that evens out tone across the mixed sections. The owner sees a plain list of what was checked. | Contrast, the number of fonts, copy length and empty sections are checked by code, which is reliable. The AI pass may only rewrite copy and theme tokens, never structure. |
| 7. Publish | A link at `/s/<shop-name>`, a QR code and a ready WhatsApp message. | That's how these owners share things. |
| 8. Day to day | A dashboard with tabs (details, menu and prices, photos, hours, website) and a voice co-pilot. | See the co-pilot under "Decisions that shape the rest". |

## Architecture

```mermaid
flowchart TD
    browser["Owner's or customer's browser"]
    vercel["Vercel: Next.js app<br/>pages, server actions, /api/*"]
    subgraph vm["Oracle VM"]
        caddy["Caddy (HTTPS)"]
        backend["Backend: server/ (Node)<br/>database, AI calls, ownership checks"]
    end
    mongo[("MongoDB Atlas")]
    gemini["Gemini<br/>questions, extraction, designs, review, co-pilot"]
    sarvam["Sarvam<br/>Hindi and English speech to text, text to speech"]

    browser --> vercel
    vercel -- "HTTPS + shared bearer token<br/>(the browser never calls the backend)" --> caddy
    caddy --> backend
    backend --> mongo
    backend --> gemini
    backend --> sarvam
```

The Next.js app on Vercel renders pages and checks the login cookie. Everything else (database, AI calls, ownership checks) happens in the backend, which only the Vercel app may call. The database URI and the AI keys stay on the VM and are never on Vercel, and Atlas only accepts connections from the VM's IP. Every push to `main` that touches the backend runs the typecheck and tests, builds an image and deploys it, and rolls back if the health check fails. [deploy/README.md](deploy/README.md) has the full setup.

### Decisions that shape the rest

**A website is data, not generated HTML.** A site is a `SiteDoc` ([lib/site/schema.ts](lib/site/schema.ts)): a theme (palette, two fonts, corner radius, spacing) and an ordered list of sections. Each section is one of 8 types with 3 hand-built layouts each ([components/sections/](components/sections/)). The AI fills in the content and picks the theme and layouts, and zod validates its output. So every site renders correctly on a phone, the owner can swap one section without breaking the rest, and the co-pilot can change a site safely.

**Facts are placeholders, filled in when the page renders.** Copy written by the AI never contains a price, a phone number, a year or the shop's name. It says `{{price:o1}}`, `{{name}}` or `{{yearsRunning}}`, and [lib/site/tokens.ts](lib/site/tokens.ts) fills those from the profile on every render. A check turns facts written out literally into placeholders. So when the owner changes a price on the dashboard, every headline that mentions it changes too, and the AI can't make up a number.

**Code decides, the model fills in.** The interview's slots and when it ends ([lib/interview/machine.ts](lib/interview/machine.ts)), how the chosen sections are put together ([lib/site/assemble.ts](lib/site/assemble.ts)), the contrast and font checks ([lib/site/checks.ts](lib/site/checks.ts)) and the co-pilot's actions are all plain code. Gemini extracts, writes and proposes. Code validates what it returns and decides what actually happens.

**Every AI step has a fallback.** [lib/ai/gemini.ts](lib/ai/gemini.ts) wraps every call with a timeout, one repair retry for invalid output and one retry on a second model when the first is overloaded. If it still fails, or there is no key, the step falls back: a scripted interview, template designs, a simple text parser for menus. The product never gets stuck on the AI, and it runs end to end with no keys at all.

**The co-pilot can only do things from a fixed list.** What the owner says becomes one or more typed actions ([lib/copilot/actions.ts](lib/copilot/actions.ts)): rename the shop, change a detail, set a price, add or remove an item, set hours, close days, show or hide a section, go to a tab. Each action is zod-checked against the shop's real items and sections. The owner confirms in plain words. Then [lib/copilot/player.ts](lib/copilot/player.ts) carries it out by clicking the real dashboard controls, so the owner sees where things live and can do it themselves next time. If the page can't be driven, the same action is applied directly. Every request is logged.

**Hindi and English everywhere.** The app, the interview, voice and the co-pilot work in both languages, and a mix of the two. Each language's strings are one file ([lib/i18n/](lib/i18n/)), and TypeScript checks that both files have the same keys.

## Stack, and why

| | Choice | Why |
|---|---|---|
| App | Next.js 16 (App Router, server actions), React 19, TypeScript | Server rendering for fast public sites on cheap phones, and one language end to end. |
| Styling | Tailwind CSS 4 | App styles live in a small set of component classes ([app/globals.css](app/globals.css)). Site themes are CSS variables, so one layout can take any theme. |
| Database | MongoDB Atlas, through Mongoose | A business is one nested document (profile, three designs, picks, the live site) that changes shape as the flow develops. A document store fits that better than tables. |
| LLM | Gemini (Flash-Lite, with a fallback model) | Structured JSON output and image input (menu photos, style examples) in one API, fast and cheap enough for a 10-minute interview. |
| Voice | Sarvam speech to text and text to speech | Made for Indian languages and Hinglish, which general speech models handle poorly. The browser's own speech is the fallback. |
| Validation | zod | Every AI output and every write is checked against the same schemas. |
| Tests | Vitest, with an in-memory MongoDB | 361 tests. The database tests never touch Atlas. |
| Hosting | Vercel (app), Docker on an Oracle VM (backend), Caddy, GitHub Actions | Keeps keys and the database off the edge, and makes deploys repeatable with rollback. |

## Run it locally

Needs Node 22.

```bash
npm install
cp .env.example .env.local
```

In `.env.local`, set `BACKEND_TOKEN` and `SESSION_SECRET` to any two long random strings (32+ characters). `.env.example` has a command that makes one. Everything else is optional:

- No `MONGODB_URI`: the backend starts an in-memory MongoDB with the demo shop already seeded. Data is lost when it stops.
- No `GEMINI_API_KEY`: every AI step uses its scripted or template fallback.
- No `SARVAM_API_KEY`: the browser's speech recognition and voices are used.

```bash
npm run dev:all      # backend on :4000 and the app on :3000
```

Open http://localhost:3000. Other commands:

```bash
npm test             # all tests (in-memory MongoDB; the first run downloads it)
npm run typecheck
npm run seed         # reset the demo shop in the database from MONGODB_URI
```

## Seed data

All of it is made up. It is in [seed/](seed/) and is loaded the first time the backend connects to an empty database, or by `npm run seed`.

- **Meera Sweets** ([seed/profile.ts](seed/profile.ts)): a published sweet shop with six items and prices, hours, an address, a story and reviews.
- **Its three designs** ([seed/sitedocs.ts](seed/sitedocs.ts)): traditional, modern and festive, written with placeholders.
- **Day-to-day data** ([seed/ops.ts](seed/ops.ts)), shaped like a small shop's accounts export: customer enquiries, invoices (one overdue) and 14 days of sales by item. Dates are relative to today, so the demo always looks current. The dashboard's enquiry and unpaid-bill numbers come from here.
- **Photos** ([seed/photos/](seed/photos/)): 4 photos of the shop and one per item, from Wikimedia Commons under CC licences. Authors and licences are in [seed/photos/CREDITS.md](seed/photos/CREDITS.md). They are not photos of a real Meera Sweets.

## How I used AI

I built this with Claude Code (Claude Opus) as the main pair-programmer. I wrote the brief, the plans and the decisions. Claude wrote most of the code, and I reviewed it, tested it in the browser and sent it back when it was wrong. The full chat history is in [chat-history/](chat-history/), one readable file per session.

What I decided or changed, rather than accepted:

- **Scope.** Interview, three designs, pick and mix, review, publish, then a dashboard with a voice co-pilot. I cut A/B testing of the owner's site to keep the core solid (see next steps).
- **Typed facts.** The first plan had the owner say everything. I changed it so names, phone numbers and the address are typed, and only the things that are better said are spoken.
- **Resources instead of questions.** Owners can hand over a menu photo or a listing link instead of answering price questions one by one.
- **Style by pointing.** I added the library of real sites to tap on, for owners who can't describe a style.
- **The stack.** I chose MongoDB over SQLite, and Gemini and Sarvam over other providers, partly because of the keys I had.
- **Frontend and backend split.** Moved the database and AI keys off Vercel onto my own VM, with CI and rollback.
- **The look of the app.** I asked for strict, quiet UI (one button system, one spacing scale) and rejected screens that looked generic. That included the first landing page, which I had redone with a live preview of the demo shop and direct links to the dashboard.
- **Demo data.** I caught that the shared demo had been edited out of shape during testing. It now has real photos and resets itself when left alone.

Inside the product, Gemini runs the interview's extraction and wording, reads menu photos and links, analyses style examples, writes the three designs, does the review pass and understands the co-pilot. Sarvam handles speech.

## Known limitations

- **Login is a demo.** No SMS is sent, and the code is 1234 for every number.
- **The demo shop is shared.** Two people using it at the same moment see each other's changes. It resets after 30 minutes without changes.
- **No agent inbox yet.** Enquiries, invoices and sales are seeded and show up as numbers on the dashboard. Drafting replies to enquiries and chasing overdue bills is not built.
- **Free-tier Gemini.** Under rate limits a step falls back to templates, which are less personal than the AI version.
- **Some links can't be read.** Instagram and some listing sites block reading. The app then asks for a screenshot.
- **Two languages.** English and Hindi only. Adding a language is one strings file plus a voice language code.
- **Photos are stored in MongoDB.** Fine for a demo, but a real product would use object storage and a CDN.
- **No custom domains.** Sites live at `pehchaan.apoorvm.com/s/<shop>`.
- **Inspiration library.** It uses screenshots of real websites ([public/inspiration/](public/inspiration/)), shown only as examples in the picker. A real product would use licensed images.

## Next steps

- **The agent inbox:** draft replies to enquiries on WhatsApp ("Sunday ko khula hai?") from the shop's own hours, and remind the owner about overdue bills.
- **A/B testing** of the owner's site, such as two hero headlines, with the winner kept automatically.
- **Real OTP** over SMS or WhatsApp, and custom domains.
- More languages (Marathi, Tamil, Bengali), since Sarvam already supports them.
- Visit, call and WhatsApp-tap counts on the dashboard, so the owner sees what the site brings in.

## Repo map

```
app/                 pages: home, /start/[id]/* (onboarding), /dashboard/[id], /s/[slug] (public site), /api/*
components/          sections/ (site layouts), onboarding/, dashboard/, editor/, ui/
lib/                 interview/, site/ (schema, generate, assemble, checks, tokens), copilot/, ai/, voice/, i18n/, db/
server/              the backend: HTTP + RPC, services (onboarding, talk, dashboard, photos, reads)
seed/                demo shop data and photos
scripts/             seed, inspiration capture/analysis, dev runner
tests/               Vitest
deploy/              Dockerfile, compose, Caddy config, VM deploy guide
```
