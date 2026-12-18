# Backend architecture discussion

Claude Code session · 2026-12-18 10:24 UTC · claude-opus-5-5

My messages and Claude's replies, in order. Tool calls are shortened to one line each (what was run or edited); their outputs are left out.

---

### 🧑 User

Here, in this project
we didnt make a backend?
why?

like the things would have been better with a backend?

### 🤖 Claude

Let me check how the project is actually wired before answering.
- *Bash*: Show package manifest, tracked files, and project memory
- *Bash*: Inspect remaining files, DB connection, a server action and an API route

You do have a backend. It isn't a separate server; it lives inside the Next.js app. That's easy to miss because there's no `server/` or `backend/` folder.

**Where the backend code is**

| Backend job | Where it lives |
|---|---|
| Database (MongoDB via Mongoose) | [lib/db/mongo.ts](lib/db/mongo.ts), [lib/db/models.ts](lib/db/models.ts) |
| REST endpoints | `app/api/*`: [stt](app/api/stt/route.ts), [tts](app/api/tts/route.ts), [photo](app/api/photo/route.ts), [extract/menu](app/api/extract/menu/route.ts), [extract/style](app/api/extract/style/route.ts) |
| Writes and business logic (Server Actions) | [app/start/actions.ts](app/start/actions.ts), `talk-actions`, `menu-actions`, `review-actions`, [app/dashboard/actions.ts](app/dashboard/actions.ts), [app/login/actions.ts](app/login/actions.ts) |
| Auth and sessions | [lib/auth/](lib/auth/session.ts) |
| AI calls (Gemini, Sarvam) | [lib/ai/gemini.ts](lib/ai/gemini.ts), [lib/voice/sarvam.ts](lib/voice/sarvam.ts), [lib/site/generate.ts](lib/site/generate.ts) |

All of this runs only on the server. The API keys and the database connection never reach the browser, which is the main thing a backend is for.

**Why it's built this way instead of a separate Express/FastAPI service**

- **One deploy.** Vercel runs the pages and the server code together, so there's no second service to host, no CORS, and no two sets of env vars to keep in sync. That mattered with today's deadline.
- **Shared types.** The Zod schemas in [lib/profile/schema.ts](lib/profile/schema.ts) and [lib/site/schema.ts](lib/site/schema.ts) cover both the forms and the database, so the frontend and backend can't drift apart.
- **Server Actions replace most of the API.** A form calls `saveBasics()` directly, with no endpoint, fetch call or JSON parsing to write.
- **Reviewers can run it easily.** Without `MONGODB_URI`, it starts an in-memory MongoDB and seeds it ([mongo.ts:12](lib/db/mongo.ts:12)), so `npm run dev` works with nothing installed.

**Where a separate backend would actually be better**

You're right that it would help in a few places. They just weren't worth the cost at this size:

1. **Long AI jobs.** Generating 3 site versions plus the consolidation pass runs inside a request. Vercel functions have time limits, so a slow Gemini response could hit them. A worker with a job queue (for example BullMQ on Redis) would make this more reliable.
2. **Live voice.** STT and TTS currently send a whole recording per request. A long-running server with WebSockets could stream audio both ways, which would make the voice co-pilot feel faster.
3. **Background work.** Scheduled jobs and webhooks (WhatsApp, analytics, the A/B testing that was moved to "next version") need a process that is always running, which serverless functions are not.
4. **Rate limiting and abuse protection** across instances is easier with a dedicated service plus Redis.

For the submission, I'd describe it as one full-stack Next.js app with a server-side data and AI layer, and list items 1–3 under the README's next steps as the point where you'd split out a worker service. That shows you weighed the tradeoff rather than skipped the backend.

---

### 🧑 User

What are the trade offs here?
we would need to shift to a proper backend in the future

### 🤖 Claude

Here's how the two options compare, and how to move to a separate backend later without a rewrite.

## What the current setup gives you, and what it costs

**What you get with Next.js as the backend**
- **Speed of building.** One repo and one deploy. A form calls a server function directly, with no endpoint to write in between.
- **One set of types.** The same Zod schemas check the forms, the API and the database, so they can't drift apart.
- **Low cost at small scale.** Vercel functions scale to zero, so you pay nothing while nobody is using the app.
- **Easy to run.** Reviewers clone it and run `npm run dev`.

**What it costs you**
- **Time limits.** Each request has to finish within the function's time limit. Generating 3 sites and then merging them is the riskiest step: one slow Gemini response and the request fails partway through.
- **Nothing runs in the background.** There are no WebSockets, cron jobs or queue workers. Live voice streaming, scheduled jobs and webhooks are hard or impossible.
- **Server Actions only work for this web app.** A mobile app, a WhatsApp bot or a partner integration can't call them, because they aren't a public API. Only the handful of `app/api/*` routes could be reused.
- **Database connections.** Every serverless instance opens its own MongoDB connection. Under load that can hit Atlas's connection limits, and cold starts pay the connection cost.
- **Everything ships together.** A UI tweak redeploys the AI logic, and a backend fix redeploys the UI. You can't scale the AI-heavy work separately from page serving.
- **Tied to Next.js and Vercel.** Server Actions and route conventions are Next-specific, and this Next version already has breaking changes (your AGENTS.md warns about this).

## What a separate backend gives you, and what it costs

**What you get**
- Long-running jobs, queues, retries, WebSockets and cron.
- One API that serves web, mobile, WhatsApp and partners.
- You can scale and deploy the AI work on its own.
- Freedom to use Python for the AI side, where the tooling is stronger.

**What it costs**
- Two deploys, two sets of env vars, plus CORS and token-based auth between the services.
- Types are no longer shared automatically. You'd need OpenAPI or tRPC-style code generation to keep them in sync.
- An always-on server costs money even when nobody is using the app, and someone has to run it (monitoring, restarts, scaling).
- Development is slower: every feature now touches a frontend and an API.

## When to move

Don't move on a schedule. Move when one of these actually happens:

1. Generation timeouts start showing up in the Vercel logs.
2. A second client appears (a mobile app or a WhatsApp bot).
3. You need scheduled or background work: A/B tests, analytics roll-ups, reminders.
4. MongoDB connection errors appear under load.

## How to move without a rewrite

The codebase is already arranged for this. The business logic lives in `lib/` (site generation, the interview, the copilot, the database models), and `app/` mostly just calls into it. Extracting it would happen in stages:

1. **Keep `app/` thin.** Server Actions and routes should only check auth, call a `lib/` function and redirect. This is the one habit to keep up from now on.
2. **Move AI generation to a worker first.** This is the biggest pain point. Put generation jobs in a queue (Redis with BullMQ, or Inngest or Trigger.dev if you want to stay serverless). The UI polls for the job's status or receives updates as they happen. The Next app stays the same otherwise.
3. **Add a versioned REST API when a second client needs one.** It would wrap the same `lib/` functions. Move auth from cookie sessions to tokens at the same point.
4. **Move `lib/` into its own service only if scale or team size calls for it.** By then it's mostly moving folders.

That's also a good story for the submission: you shipped a monolith on purpose, you know exactly where it will break, and the code already allows a staged move away from it.

---

### 🧑 User

There is a very big trade off.
If I keep the database access in this frontend, i would need to allow the access from 0.0.0.0 in mongodb ip whitelist, as vercel uses dynamic ip.
therefore a backend should be used.

### 🤖 Claude

You're right that it's a real tradeoff. But a separate backend doesn't fix it by itself.

**Small correction first:** the database access isn't in the frontend. It runs in Vercel's server functions, and the browser never sees the connection string. So the issue is network allowlisting, not exposing the database to users.

**Why a separate backend doesn't automatically solve it**

The allowlist problem comes from where the code runs, not from how the app is split up. If you move the backend to Render, Railway, Fly or Cloud Run, it usually gets changing outbound IPs too, so you'd be back to `0.0.0.0/0`. Some of those hosts do publish fixed outbound IP ranges, but those ranges are often shared by every customer in that region. Allowlisting them lets thousands of other people's apps through, which is only slightly better than allowing everyone.

What fixes it is either of these:

1. **A static outbound IP.** You can get one on a VM, on a cloud setup with a NAT gateway, or on hosts that sell a dedicated outbound IP. Vercel also sells static IPs as a paid add-on, so you could get this without a separate backend at all.
2. **Private networking.** Atlas offers private endpoints and VPC peering, so the database isn't on the public internet at all. These need a paid dedicated cluster (M10 or higher); the free M0 tier doesn't support them.

Worth knowing: MongoDB's official Vercel integration sets the allowlist to `0.0.0.0/0` itself. For serverless apps that's the setup MongoDB expects.

**How risky `0.0.0.0/0` is in practice**

The IP allowlist is one layer of protection, not the main one. Atlas still requires TLS and a username and password on every connection. Opening the allowlist means one thing: if the connection string leaks, nothing else blocks the attacker. You can reduce that risk now, at no cost:

- Use a long random password for the database user.
- Give the app's user `readWrite` on the `pehchaan` database only, with no admin role.
- Use separate users for dev and prod, and keep the prod URI only in Vercel's env settings.
- Turn on Atlas alerts for unusual connection activity, and rotate the password if anything looks off.

**What I'd do**

- **For now:** accept `0.0.0.0/0` with the hardening above, and say so in the README. It shows you saw the risk and made a deliberate choice.
- **When you split out the backend:** choose hosting with a dedicated static IP, or use Atlas private networking on a paid cluster. Allowlist only that. Then the IP restriction becomes a real benefit of the move, not something you get just by having a separate backend.

If you want, I can write that README note, or check how the database user is set up in `.env.example` and the seed scripts.

---

### 🧑 User

I have an oracle cloud vm running 24x7
and, that has a static ip
so, running through there is the best option.

### 🤖 Claude

Yes, the VM is a good fit. Atlas then only needs to allow that one IP, and the VM also fixes most of the other problems we talked about.

## The simplest way: run the whole Next.js app on the VM

You don't need to split the app into a separate backend to get the static IP. Run the same app with `next start` on the VM, and it connects to MongoDB from that IP.

**What you gain**
- **MongoDB allowlist:** only the VM's IP. This is the main thing you wanted.
- **No time limits on requests.** Generating 3 site versions and merging them can take as long as it needs.
- **A process that's always running.** WebSockets for voice streaming, cron jobs and queue workers all become possible later.
- **One steady MongoDB connection pool** instead of a new connection on every serverless cold start.
- **No code changes.** It's the same app you already have.

**What you give up compared to Vercel**
- **One machine.** If the VM goes down, the site goes down. There's no autoscaling, edge CDN or preview deploys.
- **You run it yourself:** OS updates, restarts, logs and certificates.

**Things to watch on Oracle Cloud**
- **HTTPS is required.** Browsers only allow microphone access on HTTPS pages, so the voice features won't work over plain `http://IP:3000`. Put Caddy in front of the app for automatic certificates. That needs a domain name pointed at the VM; a free subdomain works.
- **Open ports 80 and 443 in two places:** the VCN security list and the VM's own firewall. Oracle's Ubuntu images block these ports by default with iptables.
- **Free-tier idle reclaim.** Oracle can reclaim an Always Free VM if it stays nearly idle for a week, unless the account is upgraded to pay-as-you-go. Since your VM is already busy all the time, this probably won't affect you.
- **Same region.** Put your Atlas cluster in the same region as the VM, or close to it, to keep queries fast.

## The other way: keep Vercel and run only an API on the VM

Vercel serves the pages and calls an API on the VM, and only the VM talks to MongoDB. This is the "proper backend" layout, but it costs more:
- Every Server Action becomes an HTTP endpoint.
- The calls between Vercel and the VM need their own authentication.
- The VM's API is now open to the internet, so it needs rate limiting.
- The response-time limit still applies on the Vercel side.

That's days of work. Your deadline is tonight at 11:59 PM IST, so I'd do it later, if a mobile app or WhatsApp bot ever needs a shared API.

## My recommendation

Host the whole app on the VM today. I'd need to add:
1. Next's standalone build output in `next.config.ts`. I'll check the Next 16 docs first, as AGENTS.md asks.
2. A `Caddyfile` and a systemd service, or PM2, so the app restarts on its own.
3. A short deploy section in the README, including the Atlas setting that allows only the VM's IP.

Should I set up the whole app on the VM, or keep Vercel and put only an API on the VM?

---

### 🧑 User

I want the frontend to remain in vercel
and the backend tasks to be in backend.
make those changes, and also create a docker instance.
and that docker instance would run on my vm, with a caddy delegating the ip request to this.

### 🤖 Claude
- *Bash*: List server-side imports across app and lib
- *Bash*: Read auth, data loaders, config files
- *Bash*: Read onboarding, photo and login server actions
- *Bash*: Read dashboard actions, API routes and data pages
- *Bash*: Check fonts usage, Sarvam module, photo URL usage and docs folder
- *Bash*: List Next.js docs relevant to actions and routes
- *Bash*: Read Next.js backend-for-frontend guide
- *Bash*: Check fetch caching defaults and maxDuration in docs
- *Bash*: Read page files that load data, and DB models
- *Bash*: Read onboarding step pages, tests setup and gitignore
- *Bash*: Find tests depending on actions, auth or data modules

I've read the code and the Next docs. Now I'm writing the backend: one Node service under `server/` that reuses `lib/`. The Vercel side will keep thin server actions that forward to it.
- *Bash*: Check how tests call actions, Node and tool versions
- *Write*: D:\dev\Projects\Pehchaan\server\ctx.ts
- *Write*: D:\dev\Projects\Pehchaan\server\services\reads.ts
- *Write*: D:\dev\Projects\Pehchaan\server\services\account.ts
- *Write*: D:\dev\Projects\Pehchaan\server\services\onboarding.ts
- *Write*: D:\dev\Projects\Pehchaan\server\services\talk.ts

Onboarding and interview services are written. Now the dashboard, editor and photo services.
- *Write*: D:\dev\Projects\Pehchaan\server\services\dashboard.ts
- *Write*: D:\dev\Projects\Pehchaan\server\services\photos.ts
- *Write*: D:\dev\Projects\Pehchaan\server\routes.ts
- *Write*: D:\dev\Projects\Pehchaan\server\rpc.ts
- *Write*: D:\dev\Projects\Pehchaan\server\http.ts
- *Write*: D:\dev\Projects\Pehchaan\server\main.ts
- *Edit*: D:\dev\Projects\Pehchaan\server\http.ts
- *Edit*: D:\dev\Projects\Pehchaan\server\http.ts
- *Write*: D:\dev\Projects\Pehchaan\lib\backend\client.ts
- *Bash*: Make config lookup independent of the request's cookies

The backend service is done: HTTP server, auth, RPC table and file routes. I'm now rewriting the Vercel-side actions and routes as thin forwarders.
- *Bash*: Find client imports of server actions and their types
- *Bash*: Rewrite server actions as thin calls to the backend
- *Bash*: Point page data loaders and pages at the backend
- *Bash*: Replace API routes with forwarders and typecheck
- *Bash*: Trace runtime imports from the Vercel app into backend-only code
- *Bash*: Run the import tracer on the old code as a sanity check
- *Bash*: Check how tests call routes and read ESLint config
- *Bash*: Point interview and voice tests at the backend services
- *Bash*: Rename test, check file reads and JSON imports, check Docker
- *Bash*: Try bundling the backend with esbuild
- *Bash*: Check side-effect and dynamic imports in the bundle
- *Bash*: Add production DB guard, health detail, npm scripts and dev runner

The npm scripts and the local dev runner are added. Next I'll make esbuild an explicit dev dependency, then write the Docker, Caddy and env files.
- *Bash*: Add esbuild as an explicit dev dependency
- *Bash*: Write Dockerfile, compose, Caddyfile and env examples
- *Bash*: Add boundary and backend HTTP tests, typecheck, run all tests
- *Bash*: Fix regex flag, re-typecheck, rerun boundary test, lint
- *Bash*: Fix regex flag, typecheck, boundary test, lint
- *Bash*: Drop unused parameter, recheck types and lint
- *Bash*: List env variable names (not values), launch config and busy ports
- *Bash*: Add local backend URL and a generated token to .env.local
- *Bash*: Run the backend locally on port 4000 with an in-memory database
- *Bash*: Wait for backend health and show its log
- *Bash*: Add a second dev-server config on port 3100
- *_Browser__preview_start*
- *_Browser__browser_batch*
- *_Browser__preview_logs*
- *Bash*: Request key pages from the running app and show backend log
- *_Browser__browser_batch*
- *_Browser__browser_batch*
- *_Browser__get_page_text*
- *_Browser__read_console_messages*
- *Bash*: Run an end-to-end check through the Next app and the backend
- *Bash*: Fix import URL and rerun end-to-end check
- *Bash*: Check which dev servers are still running

The other session's dev server has stopped, so I'll start my own on :3100.
- *_Browser__preview_start*
- *Bash*: Rerun end-to-end check against my dev server
- *Bash*: Check the Basics form field names
- *Bash*: List valid category keys
- *Bash*: Rerun end-to-end check with a valid category

All 13 checks pass. Next I'll test the real server actions in the browser: log in, start a site, submit Basics.
- *_Browser__browser_batch*
- *_Browser__browser_batch*
- *_Browser__browser_batch*
- *_Browser__browser_batch*

The validation errors came back through the action → backend path, so that round trip works. Next I'll fill in the rest and submit.
- *_Browser__find*: textbox
- *_Browser__browser_batch*
- *_Browser__browser_batch*
- *Bash*: Show recent backend requests
- *_Browser__preview_logs*
- *Bash*: Check the draft's saved status in the backend
- *_Browser__javascript_tool*
- *_Browser__find*: Please
- *_Browser__browser_batch*
- *_Browser__browser_batch*

Basics → Talk works through the backend. One interview turn next (Skip calls `answerTalk`):
- *_Browser__browser_batch*
- *_Browser__browser_batch*

The interview turns work through the backend. Next I'll build the Docker image in the background and check the dashboard meanwhile.
- *Bash*: Build the backend Docker image
- *_Browser__browser_batch*
- *Bash*: Run the built image against a throwaway Mongo and test it
- *Bash*: Build the backend bundle and smoke-test it as the image would run it
- *Write*: D:\dev\Projects\Pehchaan\deploy\README.md
- *Bash*: Final typecheck, lint and full test run
- *Bash*: Stop my bundle test servers, clean up, final checks
- *_Browser__preview_stop*
- *Bash*: Stop my local backend and list my changed files

The frontend stays on Vercel, and all database, Gemini and Sarvam work now runs in a separate backend meant for your VM. That backend runs in Docker behind Caddy, and MongoDB Atlas can allow just the VM's static IP.

Tests pass, and I clicked through start → Basics → the interview, and the dashboard, locally. The Docker image itself was never built, because Docker Desktop isn't running on this machine. I tested the same bundle the image runs, started with the same command, but run `docker compose up -d --build` before relying on it.

## How it fits together

- **Vercel (Next.js)** renders pages and handles the login cookie. Its server actions and `/api/*` routes now just check who's logged in, call the backend, and redirect. Vercel no longer needs `MONGODB_URI`, `GEMINI_API_KEY` or `SARVAM_API_KEY`.
- **Backend (`server/`)** is a plain Node HTTP server that reuses the code in `lib/`. It holds all the database and AI logic and checks who owns a business on every change. Every request needs the shared `BACKEND_TOKEN`; only `/health` is open.
- The browser never talks to the VM. Photo URLs stay `/api/photo/<id>` and Vercel fetches them from the backend.
- A new test (`tests/boundary.test.ts`) fails if any page or component ever imports database or AI code again.

## Files to look at

- [server/services/](server/services/): the old action logic, moved over almost unchanged. A redirect now comes back as `{ redirect }` and the Vercel action follows it.
- [lib/backend/client.ts](lib/backend/client.ts): the typed `backend("saveHours", id, hours)` call that Vercel uses.
- [deploy/](deploy/): the Dockerfile, `docker-compose.yml`, `Caddyfile`, `.env.example` and a step-by-step [README](deploy/README.md). The README covers opening ports 80 and 443 in both Oracle's security list and the VM's own firewall, which is a common Oracle snag.
- `npm run dev:all` runs the backend (:4000) and the app (:3000) together on your machine.

## Things you should know

- **HTTPS needs a host name.** Caddy can't get a certificate for a bare IP. If you don't have a domain, use `<ip-with-dashes>.sslip.io` (for example `203-0-113-7.sslip.io`), which points at your IP and works with Caddy.
- **I edited your `.env.local`.** I added `BACKEND_URL=http://localhost:4000` and a generated `BACKEND_TOKEN` so local dev works. Use a fresh token for production.
- **Another session is editing this folder.** It has uncommitted language-switch changes (`LangSwitch.tsx`, `lib/i18n/server.ts`, `globals.css`, and others). My code uses its `lib/i18n/server.ts`, and some files contain both its edits and mine (`app/sites/page.tsx`, `app/login/page.tsx`, the dashboard pages). A commit now would include both.
- **Existing bug, separate from the split:** on the Basics form, the business category comes back unselected after any validation error.

Should I commit this now, or wait?

