# Deploying Pehchaan: Vercel app + backend on the Oracle VM

```
Browser ──► Vercel (Next.js: pages, server actions, /api/*)
                │  HTTPS, Authorization: Bearer BACKEND_TOKEN, x-account-id
                ▼
            Oracle VM ── shared Caddy (/opt/edge) :443 ──► pehchaan-api:4000 (server/, /opt/pehchaan)
                                                              │
                                                              ├──► MongoDB Atlas (allowlist: the VM's IP)
                                                              ├──► Gemini
                                                              └──► Sarvam
```

- **Vercel** renders pages and runs the server actions, which are now thin: check the login cookie, call the backend, redirect. It holds no database URI or AI keys.
- **Backend** (`server/`) does all the work: MongoDB, Gemini, Sarvam, ownership checks. Only the Vercel app calls it, with a shared `BACKEND_TOKEN`. The browser never talks to it.
- **Caddy** is the VM's one front door, shared with VoiceMitra (it lives in `/opt/edge` and no project's CI touches it). It finds the backend as `pehchaan-api:4000` on the `edge` Docker network.
- **CI/CD** ([`.github/workflows/backend.yml`](../.github/workflows/backend.yml)): every push to `main` that touches the backend runs typecheck + tests, builds an ARM image on `ghcr.io/apoorv012/pehchaan-backend`, then SSHes into the VM and runs [`remote-deploy.sh`](remote-deploy.sh), which pulls it, restarts, waits for `/health` to say `"db":true` and rolls back if it doesn't.

The VM was set up for VoiceMitra already (Docker, the `edge` network, ports 80/443, Caddy). Steps 1–5 are once only.

## 1. DNS (Cloudflare)

Add an **A** record: name `pehchaan-api`, the VM's IP, proxy **off** (grey cloud), so Caddy can get the certificate itself. Wait until this prints the VM's IP:

```bash
nslookup pehchaan-api.apoorvm.com 1.1.1.1
```

## 2. MongoDB Atlas

Atlas → Network Access: add the **VM's IP** (`<ip>/32`). Once the backend works, delete `0.0.0.0/0` if it's there.

## 3. The server folder and its secrets

*Server:*

```bash
sudo install -d -o ubuntu -g ubuntu -m 0750 /opt/pehchaan
```

*PC:* copy `deploy/.env.example` to a file **outside the repo**, fill it in, send it, then delete the local copy:

```bash
scp -i "$KEY" pehchaan.env "$SERVER:/opt/pehchaan/.env"
ssh -i "$KEY" "$SERVER" "chmod 600 /opt/pehchaan/.env"
```

## 4. GitHub: deploy key and secrets

The VoiceMitra deploy key can be reused, or make one just for this repo (*PC, PowerShell*):

```powershell
$DKEY = "$HOME\.ssh\pehchaan-deploy"; ssh-keygen -t ed25519 -f $DKEY -N "" -C "pehchaan github-actions deploy"
```
```powershell
$pub = Get-Content "$DKEY.pub"; ssh -i $KEY $SERVER "echo '$pub' >> ~/.ssh/authorized_keys"
```

Then, in this repo:

```powershell
Get-Content -Raw $DKEY | gh secret set DEPLOY_SSH_KEY
```
```powershell
gh secret set DEPLOY_HOST --body "<vm ip>"
```
```powershell
$hostKey = ssh -i $KEY $SERVER "cat /etc/ssh/ssh_host_ed25519_key.pub"; gh secret set DEPLOY_KNOWN_HOSTS --body "<vm ip> $hostKey"
```
```powershell
gh variable set DEPLOY_ENABLED --body "true"
```

Push to `main` (or **Actions → Backend → Run workflow**). When it's green, on the server:

```bash
curl -s http://127.0.0.1:4000/health      # {"ok":true,"db":true}
```

The build job uses GitHub's `ubuntu-24.04-arm` runner. If that runner isn't available to this private repo, change it to `ubuntu-24.04`, and add `- uses: docker/setup-qemu-action@v3` before the buildx step (slower, emulated).

## 5. Caddy

Only once step 1 shows the right IP (failed certificate attempts are rate-limited). *PC:*

```bash
scp -i "$KEY" deploy/edge/pehchaan.caddy "$SERVER:/opt/edge/conf/sites/"
```

*Server* (VoiceMitra stays up):

```bash
cd /opt/edge && docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile && docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
```

From anywhere: `curl https://pehchaan-api.apoorvm.com/health`.

## 6. Vercel

Project → Settings → Environment Variables:

| Name | Value |
| --- | --- |
| `BACKEND_URL` | `https://pehchaan-api.apoorvm.com` |
| `BACKEND_TOKEN` | the same value as in `/opt/pehchaan/.env` |
| `SESSION_SECRET` | 32+ random characters (signs login cookies; Vercel only) |
| `NEXT_PUBLIC_BASE_URL` | your Vercel URL |
| `MONGOMS_DISABLE_POSTINSTALL` | `1` (skips a MongoDB binary download during the build; Vercel no longer needs it) |

Remove `MONGODB_URI`, `GEMINI_API_KEY` and `SARVAM_API_KEY` from Vercel, then redeploy.

## Day to day

- **Logs:** `cd /opt/pehchaan && docker compose logs -f api`
- **Change a secret:** edit `/opt/pehchaan/.env`, then `docker compose up -d` there.
- **Roll back by hand:** the VM keeps the current image and the one before: `docker image ls ghcr.io/apoorv012/pehchaan-backend`, then `IMAGE_TAG=<sha> docker compose up -d`.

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
