# Deploying Pehchaan: Vercel app + backend on the VM

```
Browser ──► Vercel (Next.js: pages, server actions, /api/*)
                │  HTTPS, Authorization: Bearer BACKEND_TOKEN, x-account-id
                ▼
            VM (static IP) ── Caddy :443 ──► backend container :4000 (server/)
                                                 │
                                                 ├──► MongoDB Atlas (allowlist: the VM's IP only)
                                                 ├──► Gemini
                                                 └──► Sarvam
```

- **Vercel** renders pages and runs the server actions, which are now thin: check the login cookie, call the backend, redirect. It holds no database URI or AI keys.
- **Backend** (`server/`) does all the work: MongoDB, Gemini, Sarvam, ownership checks. Only the Vercel app calls it, with a shared `BACKEND_TOKEN`. The browser never talks to it.
- **Caddy** terminates HTTPS and forwards requests to the container. The container port isn't published on the host.

## 1. On the VM (once)

1. Install Docker with the Compose plugin (`docker compose version` should work).
2. Open ports **80 and 443**:
   - Oracle Cloud console: VCN → Security List → add ingress rules for TCP 80 and 443 (and UDP 443 for HTTP/3) from `0.0.0.0/0`.
   - On the VM itself, Oracle's Ubuntu images block these ports with iptables:
     ```bash
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```
3. Choose the backend's address (`BACKEND_SITE`). It needs a host name to get HTTPS:
   - your own subdomain with an A record pointing at the VM (`api.example.com`), or
   - no domain: the IP with dashes plus `.sslip.io` (`203-0-113-7.sslip.io` resolves to `203.0.113.7`).

   `http://<ip>` also works but sends the token unencrypted, so use it only for a quick test.

## 2. MongoDB Atlas

Atlas → Network Access: add the **VM's IP** (`203.0.113.7/32`). Once the backend works, delete `0.0.0.0/0`.

## 3. Start the backend

```bash
git clone <this repo> pehchaan && cd pehchaan/deploy
cp .env.example .env        # fill in BACKEND_SITE, BACKEND_TOKEN, MONGODB_URI, GEMINI_API_KEY, SARVAM_API_KEY
docker compose up -d --build
docker compose logs -f backend   # "[backend] database ready"
curl https://<BACKEND_SITE>/health   # {"ok":true,"db":true}
```

The image builds on the VM itself, so an ARM (Ampere) VM works without cross-building.

To update after a `git pull`, run `docker compose up -d --build`.

## 4. Vercel

Project → Settings → Environment Variables:

| Name | Value |
| --- | --- |
| `BACKEND_URL` | `https://<BACKEND_SITE>` |
| `BACKEND_TOKEN` | the same value as in `deploy/.env` |
| `SESSION_SECRET` | 32+ random characters (signs login cookies; Vercel only) |
| `NEXT_PUBLIC_BASE_URL` | your Vercel URL |
| `MONGOMS_DISABLE_POSTINSTALL` | `1` (skips a MongoDB binary download during the build; Vercel no longer needs it) |

Remove `MONGODB_URI`, `GEMINI_API_KEY` and `SARVAM_API_KEY` from Vercel, then redeploy.

## Local development

`.env.local` holds both halves (see `.env.example`). Then:

```bash
npm run dev:all      # backend on :4000 and the Next app on :3000
```

or run `npm run backend` and `npm run dev` in two terminals. With no `MONGODB_URI`, the backend starts an in-memory MongoDB with the demo shop.

## What runs where

| Concern | Where |
| --- | --- |
| Login cookie (sign / verify) | Vercel (`lib/auth/session.ts`) |
| Login code check, accounts | backend (`server/services/account.ts`) |
| "May this account change this business?" | backend, on every write (`server/ctx.ts`) |
| "May this account see this page?" | Vercel (`lib/auth/owner.ts`), from the owner id the backend returns |
| Database, Gemini, Sarvam | backend only (`tests/boundary.test.ts` fails if the app imports them) |
