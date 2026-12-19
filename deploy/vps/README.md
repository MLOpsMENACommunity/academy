# The academy on the VPS

**Status: in progress.** These files prepare the move from Cloudflare Containers to our
Hostinger VPS (KVM 4, Paris: 4 vCPU, 16 GB RAM, 200 GB disk, 16 TB traffic a month, Ubuntu
26.04, Docker). Nothing in production uses them yet; the switch follows the checklist in
[Cutover](#cutover).

Rules for this move: **no extra cost** (the VPS is paid for 2 years; Cloudflare drops to its
free plan), **no slower than today** (we measure before switching), and **stay inside every
limit** of the server ([Limits](#limits)).

```
visitor → Cloudflare (DNS, WAF, edge cache, Worker) ──TLS (Origin CA + Authenticated Origin Pulls)──▶ VPS
VPS: ufw allows 80/443 from Cloudflare's IP ranges only; 22 (SSH, keys only, rate-limited)
   nginx (host, one file per domain) ─┬─ 127.0.0.1:3000  web (Next.js)
                                      └─ 127.0.0.1:4000  api (NestJS) ── postgres:5432 (internal)
   api → R2 (files) · Resend / Brevo / Mailjet (email, free tiers)
```

## Files

| File                                          | What it is                                                                                                                                                                                                                                                                    |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compose.yml`                                 | postgres, api, web, with memory and CPU limits and health checks. web and api are published on **127.0.0.1 only** (for nginx); never `0.0.0.0`, because Docker-published ports bypass ufw                                                                                     |
| `env.example`                                 | Every setting, with comments. The real file is `/opt/academy/.env` (root, mode 600, never committed)                                                                                                                                                                          |
| `bin/deploy`                                  | Deploy a tag, `rollback`, `status`. Waits for the containers to be healthy                                                                                                                                                                                                    |
| `bin/deploy-from-ssh`                         | Forced command for the CI deploy key (it can only run `deploy`)                                                                                                                                                                                                               |
| `bin/sync-env`                                | Sets secrets in `.env` from hidden prompts; never prints them                                                                                                                                                                                                                 |
| `bin/neon-copy`                               | Copies the Neon database into the VPS Postgres (Neon is only read); asks for the Neon URL hidden, or reads it on stdin from CI                                                                                                                                                |
| `backup/db-backup.sh`, `backup/db-restore.sh` | Daily encrypted database backups to Google Drive (plus the last 3 on the server); restore and drill                                                                                                                                                                           |
| `monitor/health.sh`                           | Server health check every 5 minutes, emails Aya and Hossam                                                                                                                                                                                                                    |
| `nginx/`                                      | nginx for every site on the VPS: `conf.d/` (TLS, limits, visitor IP, flood guard), `snippets/academy-proxy.conf`, `sites-available/` (one file per domain: `00-default.conf` catch-all, `academy.mlopsmena.com.conf`, `nash2a.com.conf` stub, `_template.conf`), `install.sh` |
| `firewall/ufw-cloudflare.sh`                  | 80/443 open to Cloudflare's IP ranges only (refreshed weekly), SSH always kept; also refreshes nginx's real-IP list                                                                                                                                                           |
| `systemd/*`                                   | Timers: backup (daily 01:00 UTC), health (5 min), image clean-up (weekly), Cloudflare IP ranges (weekly)                                                                                                                                                                      |

## Layout on the server

```
/opt/academy/
  compose.yml  .env (600)  .deploy.env (current tag)  .deploy.previous
  bin/deploy  bin/deploy-from-ssh  bin/sync-env  bin/neon-copy
  backup/db-backup.sh  backup/db-restore.sh  backup/age-recipient.txt  backup/rclone.conf (600)
  backup/local/ (700: last 3 encrypted dumps)  backup/last-success
  monitor/health.sh
  nginx/  firewall/
/etc/nginx/conf.d/        academy-hardening.conf, cloudflare-realip.conf, academy-origin-auth.conf (600, generated)
/etc/nginx/sites-available/  one file per domain, linked into sites-enabled/ when its certificate is present
/etc/ssl/cloudflare/      <zone>.pem, <zone>.key (600), origin-pull-ca.pem
```

## First-time setup (once, over SSH as `aya` or `hossam`)

1. **Files:** copy this folder to `/opt/academy` (`sudo install -d -m 755 /opt/academy`, then
   `sudo cp -r deploy/vps/* /opt/academy/`), `sudo cp env.example /opt/academy/.env`,
   `sudo chmod 600 /opt/academy/.env`.
2. **Secrets:** run the "Copy secrets to the VPS" workflow (see
   [Secrets from GitHub](#secrets-from-github)), or `sudo /opt/academy/bin/sync-env --missing`
   and paste each value from the GitHub `production` environment or the provider dashboards. Generate the new ones:
   `POSTGRES_PASSWORD` (`openssl rand -base64 32 | tr -d '/+=' | head -c 40`), and put the same
   password into `DATABASE_URL` and `DIRECT_DATABASE_URL`.
3. **Pull access to the images:** nothing to do once the two packages are public (see
   [Images](#images-ghcr)). Only if they are kept private: create a fine-grained or classic
   GitHub token with only `read:packages`, then `sudo docker login ghcr.io -u <github user>`
   and paste it (root pulls, because `bin/deploy` runs as root).
4. **Web server (nginx) and certificates:** see [Web server](#web-server-nginx-and-cloudflare-certificates)
   below: create the Origin CA certificate in Cloudflare and save it on the server, set
   `ORIGIN_SHARED_SECRET`, run `sudo /opt/academy/nginx/install.sh`, then
   `sudo /opt/academy/firewall/ufw-cloudflare.sh`.
5. **Deploy user** (for CI): see [Deploy user](#deploy-user-ci) below.
6. **Timers:** `sudo cp /opt/academy/systemd/* /etc/systemd/system/`, then
   `sudo systemctl daemon-reload && sudo systemctl enable --now academy-health.timer academy-db-backup.timer academy-docker-prune.timer academy-cloudflare-ips.timer`.
   Also `sudo apt install age rclone vnstat`.
7. **First start:** `sudo /opt/academy/bin/deploy <current production tag>`.

## Secrets from GitHub

The secrets live in the GitHub `production` environment. The **Copy secrets to the VPS**
workflow (`.github/workflows/vps-secrets.yml`) copies them into `/opt/academy/.env`, so
nobody pastes them by hand. Run it from the latest release tag; a production approver
approves it like a deploy:

```
gh workflow run vps-secrets.yml --ref vYYYY.MM.DD-N                       # secrets only
gh workflow run vps-secrets.yml --ref vYYYY.MM.DD-N -f copy_database=true # and copy Neon
```

- The values go over SSH on stdin to the deploy key's forced command (`deploy secrets`,
  `deploy neon-copy`): never on a command line, never printed.
- `bin/sync-env --stdin` accepts only a fixed list of secret names. It refuses `DATABASE_URL`,
  `POSTGRES_PASSWORD` and every switch (`JOBS_ENABLED`, `RUN_*`, `EMAIL_*`), which stay
  server-only. An empty GitHub secret leaves the server's value alone.
- `copy_database=true` runs `bin/neon-copy` with `DIRECT_DATABASE_URL` (Neon is only read) and
  **replaces** the VPS database: use it for the test copy and for the final copy in the cutover
  window, never after the cutover.
- New values apply at the next deploy (`deploy <current tag>`).

## SSH through the Cloudflare Tunnel

GitHub's runners get a different Azure IP on every run and the hosting firewall drops SSH from
some of them, so a deploy over `189.105.38.238:22` fails at random. SSH therefore goes through a
Cloudflare Tunnel: `cloudflared` on the VPS connects out to Cloudflare, and Cloudflare Access
lets in only the GitHub service token and the core team. Port 22 is then closed to the internet.

- **Server:** `cloudflared` runs as a service (`sudo cloudflared service install <tunnel token>`),
  tunnel `academy-vps-ssh`, ingress `ssh-academy.mlopsmena.com → ssh://localhost:22` (a
  one-level subdomain, so Universal SSL covers it). The tunnel token and the service token are in
  `~/.config/mlops-academy/tunnel.env` on Aya's laptop.
- **Access application** `ssh-academy.mlopsmena.com`: a Service Auth policy for the service token
  `github-actions-deploy`, and an Allow policy for aya@ and hossam@mlopsmena.com (one-time PIN).
- **GitHub** (production environment secrets): `VPS_SSH_HOSTNAME=ssh-academy.mlopsmena.com`,
  `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`. With these set, `deploy-vps.yml` installs
  `cloudflared` and connects through it (`HostKeyAlias` keeps the pinned host key check);
  without them it falls back to `VPS_HOST:22`.
- **Aya and Hossam:** `brew install cloudflared`, then in `~/.ssh/config`:

  ```
  Host academy-vps
    HostName ssh-academy.mlopsmena.com
    User aya            # or hossam
    HostKeyAlias 189.105.38.238
    ProxyCommand cloudflared access ssh --hostname %h
  ```

- **From a browser** (any computer, nothing to install): open https://ssh-academy.mlopsmena.com,
  sign in with the email code, then log in as `aya` or `hossam` with your key. The Access app is
  type `ssh` (browser-rendered terminal).
- **Emergency:** the Hostinger hPanel → VPS → Browser terminal works even if the tunnel is down.

  `ssh academy-vps` opens a browser once for the email code. Check this works **before** closing
  port 22 (`sudo ufw delete limit 22/tcp`). To undo: `sudo ufw limit 22/tcp`, or the Hostinger
  browser console if nothing else works.

## Deploy user (CI)

CI deploys with its own SSH key, on its own user `deploy`, never with Aya's or Hossam's keys.
The key's `authorized_keys` line forces `bin/deploy-from-ssh`, which accepts only
`deploy <tag>`, `deploy rollback`, `deploy status`, `deploy secrets` or `deploy neon-copy` (so no
shell; the last two read stdin, see [Secrets from GitHub](#secrets-from-github)), and `restrict` turns off
the terminal (no-pty), port, agent and X11 forwarding and `~/.ssh/rc`. `sudo` lets `deploy`
run exactly one root-owned script.

**1. On Aya's laptop: make the key** (no passphrase: CI can't type one; the private key goes
only into the GitHub secret, then is deleted from the laptop):

```
ssh-keygen -t ed25519 -N "" -C github-deploy@academy -f ./academy-deploy
```

**2. On the server** (as `aya` or `hossam`):

```
sudo adduser --disabled-password --gecos "" deploy
# bin/ must be root-owned and not writable by deploy, or sudo would run whatever deploy wrote there
sudo chown -R root:root /opt/academy/bin && sudo chmod 755 /opt/academy/bin /opt/academy/bin/*
echo 'deploy ALL=(root) NOPASSWD: /opt/academy/bin/deploy *' | sudo tee /etc/sudoers.d/academy-deploy
sudo chmod 440 /etc/sudoers.d/academy-deploy && sudo visudo -cf /etc/sudoers.d/academy-deploy
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
# paste ONE line: the forced command, then the contents of academy-deploy.pub
echo 'command="/opt/academy/bin/deploy-from-ssh",restrict ssh-ed25519 AAAA... github-deploy@academy' \
  | sudo install -m 600 -o deploy -g deploy /dev/stdin /home/deploy/.ssh/authorized_keys
```

Add `deploy` to `AllowUsers` in `/etc/ssh/sshd_config.d/00-hardening.conf`, then
`sudo sshd -t && sudo systemctl reload ssh`. Print the host key's fingerprint for step 3:
`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`.

**3. Pin the host key.** On the laptop, `ssh-keyscan -t ed25519 189.105.38.238 > known_hosts`,
then `ssh-keygen -lf known_hosts` must print the **same** fingerprint as the server did. If it
differs, stop: something is between you and the server.

**4. Check from the laptop:** `ssh -i ./academy-deploy deploy@189.105.38.238 deploy status`
prints what is running; `ssh -i ./academy-deploy deploy@189.105.38.238` (no command) must
refuse with `only: deploy <tag> | ...`.

**5. GitHub secrets** (Settings → Environments → **production** → Environment secrets; never
repository secrets, so only an approved production deploy can read them):

| Secret            | Value                                                   |
| ----------------- | ------------------------------------------------------- |
| `VPS_SSH_KEY`     | the whole private key file `academy-deploy`             |
| `VPS_HOST`        | `189.105.38.238`                                        |
| `VPS_USER`        | `deploy`                                                |
| `VPS_KNOWN_HOSTS` | the line in `known_hosts` from step 3 (checked by hand) |

Then delete `academy-deploy` from the laptop (`rm academy-deploy`). To revoke CI's access,
delete the line from `/home/deploy/.ssh/authorized_keys`; to rotate, repeat 1, 2 (the
`authorized_keys` line) and 5.

## Images (GHCR)

**Release to production** with target `vps` (`.github/workflows/deploy-vps.yml`) builds both
images for linux/amd64 and pushes them with the workflow's own `GITHUB_TOKEN` (no stored
token) to `ghcr.io/mlopsmenacommunity/academy-api` and `academy-web`, tagged with the release
tag, the full commit SHA and its first 12 characters. A layer cache lives under the
`buildcache` tag of each package. A tag that is already in GHCR is not rebuilt, so a re-run or
a rollback deploys exactly the image that was approved before.

**The packages are public.** Nothing secret is in them: the repository itself is public, the
Dockerfiles copy only source code (`.dockerignore` drops every `.env`), and the only build-time
values are the public `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ACADEMY_ENVIRONMENT` and the commit
SHA. Every secret reaches the containers at run time from `/opt/academy/.env`. Public packages
mean no long-lived GitHub token on the server, and they are free. After the first release
pushes them, an org owner sets each package to public once: GitHub → the organisation →
Packages → `academy-api` (then `academy-web`) → Package settings → Change visibility →
Public. If a secret ever has to be baked into an image, make the packages private first and
use the read-only token in first-time setup step 3.

## Everyday use

| Task             | Command                                                                                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is running  | `sudo /opt/academy/bin/deploy status`                                                                                                                                                   |
| Deploy a release | Normally CI: **Actions → Release to production**, from the tag, target `vps` (an approver approves the `production` environment); by hand: `sudo /opt/academy/bin/deploy v2026.11.29-1` |
| Roll back        | `sudo /opt/academy/bin/deploy rollback` (previous tag; images stay in GHCR)                                                                                                             |
| Change a secret  | `sudo /opt/academy/bin/sync-env NAME`, then redeploy the current tag                                                                                                                    |
| Logs             | `cd /opt/academy && sudo docker compose logs -f --tail 100 api`                                                                                                                         |
| Stop / start     | `sudo docker compose -f /opt/academy/compose.yml stop` / `start`                                                                                                                        |

## Backups (free, no Cloudflare)

Backups never touch Cloudflare (no R2), so they can't add a Cloudflare charge.

- **Daily database backup** at 01:00 UTC (03:00 Cairo): `pg_dump` → encrypted with
  [age](https://age-encryption.org) → uploaded to **Aya's Google Drive** (`academy-backups/`),
  size checked. Drive keeps **14 daily and 8 weekly** (Sunday) copies.
- **Quick-restore copy on the server:** the last **3** encrypted dumps stay in
  `/opt/academy/backup/local` (root-only, files mode 600).
- **Weekly whole-server backup** by Hostinger (included in the KVM plan, on by default).
- **Encryption key (Aya, once, on her laptop):** `age-keygen -o academy-backup.key`. Keep the
  line starting `AGE-SECRET-KEY-` **offline** (password manager); it is the only way to read a
  backup. Copy only the public line (`age1…`) to `/opt/academy/backup/age-recipient.txt` on the
  server. The server can write backups but never read them.
- **Google Drive access (Aya does this herself; nobody else types her Google login):**
  1. On the laptop: `brew install rclone`, then
     `rclone authorize "drive" --drive-scope drive.file`. A browser opens; sign in and allow.
     It prints a token (a block of JSON).
  2. On the server: `sudo rclone config --config /opt/academy/backup/rclone.conf` → new remote
     `gdrive`, type `drive`, scope `drive.file`, answer **No** to "Use web browser", paste the
     token. `drive.file` means rclone can only see the files it creates, not the rest of Drive.
  3. `sudo chmod 600 /opt/academy/backup/rclone.conf`, then run one backup by hand:
     `sudo systemctl start academy-db-backup && journalctl -u academy-db-backup -n 20`.
- **Restore:** `sudo /opt/academy/backup/db-restore.sh --list` shows the copies on Drive and on
  the server; `sudo /opt/academy/backup/db-restore.sh <name>` uses the local copy if it exists,
  otherwise downloads it from Drive, then asks for the age private key (Aya pastes it; it is
  never written to disk). By default it restores into a scratch database
  `academy_restore_test`; only `--into-production` replaces production (it stops api and web
  and asks you to type RESTORE).
- **Monthly restore drill** (first Monday): restore the newest backup into
  `academy_restore_test` and compare the printed user and enrolment counts with the site. A
  backup we have never restored is not a backup.

## Alerts (free; nobody gets payment details)

- **From outside, UptimeRobot (free plan):** one HTTP monitor on
  `https://academy.mlopsmena.com/api/health`, **every 10 minutes**, alerting Aya and Hossam by
  email after **2 failures in a row**. It loads only that small public page, like one visitor:
  144 requests a day, less than a single student's page views, so it adds no real load. Sign-up
  needs only an email address; no card, no server access.
- **From inside, `monitor/health.sh` (every 5 minutes):** reads local numbers only (it makes
  no requests to the site) and emails `ALERT_EMAILS` when CPU averages over 70% for 30
  minutes, RAM is over 85%, disk over 80%, a container is unhealthy or restarting, the last
  backup on Google Drive is older than 26 hours or its upload failed, or this month's outgoing traffic
  passes 8 TB (50% of 16 TB). At most one email per problem every 6 hours, plus one when it
  clears. It sends through Brevo or Resend's API with its own low-volume key
  (`ALERT_PROVIDER`, `ALERT_API_KEY`).
- **Sentry** keeps reporting application errors.

## Limits

| Limit   | Value                                                                             | How we stay inside it                                                                                                                                                        |
| ------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CPU     | 4 vCPU. Hostinger throttles a VPS whose CPU stays high for more than ~180 minutes | Per-container limits: postgres 1, api 1, web 1 (nginx on the host uses very little). Alert at 70% average over 30 min. Heavy jobs for other apps (Whisper) get their own cap |
| RAM     | 16 GB                                                                             | postgres 2 GB, api 1.5 GB, web 1 GB, nginx ~50 MB: ~4.6 GB for the academy, the rest for the other apps. Alert at 85%                                                        |
| Disk    | 200 GB                                                                            | Docker logs capped at 3 × 10 MB per container, weekly image prune, backups go to Google Drive (only the last 3 stay on the server). Alert at 80%                             |
| Traffic | 16 TB a month                                                                     | Pages and assets are cached by Cloudflare; videos are not served from here unless decided later. Alert at 50%                                                                |
| Network | Hostinger doesn't publish the port speed                                          | Everything cacheable is served from Cloudflare's edge, not the VPS                                                                                                           |

## Security

- Only three ports are open: **80 and 443 to Cloudflare's IP ranges only** (so the WAF and cache
  can't be bypassed even if someone learns the server's IP), and **22** for SSH. Containers are
  published on `127.0.0.1` only; never publish on `0.0.0.0` (Docker bypasses ufw).
- TLS from Cloudflare to the server with a **Cloudflare Origin CA certificate** (15 years, no
  renewals) in SSL mode **Full (strict)**, and **Authenticated Origin Pulls**: nginx accepts only
  connections that present Cloudflare's client certificate. Unknown hostnames get no
  certificate at all (`00-default.conf`).
- The Worker's origin hostname (`academy-origin.mlopsmena.com`) also requires a shared secret
  (`X-Origin-Auth`), because the standard Authenticated Origin Pulls certificate is the same
  for every Cloudflare customer.
- SSH: keys only, no root login, `AllowUsers` lists who may log in; the CI key is a forced
  command for `deploy` only, its secrets are in the `production` environment (required
  reviewers), and CI checks the server's pinned host key.
- Postgres is only on the internal Docker network.
- Secrets live only in `/opt/academy/.env` (600) and the GitHub `production` environment.
  Backups are encrypted, and the decryption key is not on the server.
- Automatic security updates, with a reboot at 02:00 UTC when one needs it (containers come
  back by themselves).

## Web server (nginx and Cloudflare certificates)

nginx runs on the host (not in Docker) with **one file per domain** in
`/etc/nginx/sites-available/`. `nginx/install.sh` installs and updates everything and is safe
to re-run; a site is only enabled once its certificate is on the server.

**How a request reaches the app**

| Path                                    | Goes to                | Notes                                                           |
| --------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| `/api`, `/api/*`                        | `127.0.0.1:4000` (API) | same split as the Worker (`deploy/cloudflare/src/index.ts`)     |
| `/api/internal/revalidate`              | `127.0.0.1:3000` (web) | only with the shared secret (the Worker, after an admin edit)   |
| other `/api/internal/*`, `/_internal/*` | 404                    | never public; the jobs run inside the API (`JOBS_ENABLED=true`) |
| everything else                         | `127.0.0.1:3000` (web) |                                                                 |

Two hostnames point at the VPS (orange-cloud `A` records, so the IP stays hidden):

- **`academy-origin.mlopsmena.com`**: where the Worker fetches from. Refused (403) without
  `X-Origin-Auth: <ORIGIN_SHARED_SECRET>`.
- **`academy.mlopsmena.com`**: reached directly only if the Worker is skipped (its route set to
  "fail open" and the free plan's 100,000 requests a day used up), so the site keeps working.

**Visitor IP (rate limits and login lockout stay per visitor).** The API trusts one proxy hop
(`trust proxy 1`), so nginx sends exactly one IP in `X-Forwarded-For`, replacing whatever the
client sent:

- request from the Worker with the right secret: the IP the Worker put in `X-Academy-Client-IP`
  (the Worker sees the real visitor; Cloudflare only sees the Worker);
- direct from Cloudflare: `CF-Connecting-IP`, believed only for connections from Cloudflare's
  ranges (`conf.d/cloudflare-realip.conf`);
- anything a client sends in `X-Forwarded-For`, `X-Academy-Client-IP` or `X-Origin-Auth` is
  dropped and never reaches the app.

Check after setup (from the server):

```
# 1. Spoofing is ignored (the API logs the Cloudflare-side IP, not 6.6.6.6):
curl -s https://academy.mlopsmena.com/api/health -H 'X-Forwarded-For: 6.6.6.6' -H 'X-Academy-Client-IP: 6.6.6.6'
# 2. The origin hostname refuses requests without the secret: expect 403
curl -s -o /dev/null -w '%{http_code}\n' https://academy-origin.mlopsmena.com/api/health
# 3. Nobody reaches the server around Cloudflare: from any other machine, expect a timeout
curl -m 5 -k https://189.105.38.238/
```

The same behaviour was tested locally (nginx 1.31 with dummy certificates and echo
upstreams): spoofed headers ignored, 403 without the secret, the Worker's visitor IP passed as
a single `X-Forwarded-For`, `/api/internal/*` 404, unknown hostnames refused at the TLS
handshake, port 80 → 301 https.

**One-time setup in the Cloudflare dashboard (Aya), per domain (zone):**

1. **SSL/TLS → Origin Server → Create certificate:** RSA or ECC, hostnames `mlopsmena.com` and
   `*.mlopsmena.com`, validity **15 years**. Copy the certificate and the private key **straight
   onto the server** (never into git, email or chat):
   `sudo install -m 644 /dev/stdin /etc/ssl/cloudflare/mlopsmena.com.pem` (paste, Ctrl-D) and
   `sudo install -m 600 /dev/stdin /etc/ssl/cloudflare/mlopsmena.com.key` (paste, Ctrl-D).
   The key is shown only once; if it is lost, revoke the certificate and make a new one.
2. **SSL/TLS → Overview:** encryption mode **Full (strict)**.
3. **SSL/TLS → Origin Server → Authenticated Origin Pulls:** **On** (zone-level). nginx then
   accepts only Cloudflare's client certificate (`origin-pull-ca.pem`, downloaded and checked by
   fingerprint by `install.sh`). Optional, stronger: upload a zone-specific AOP certificate
   (Cloudflare API, zone-level custom certificate) so even other Cloudflare zones can't reach the
   server; check that the plan allows it first. The shared secret covers this case either way.
4. **DNS:** `A academy-origin → 189.105.38.238`, proxied (orange cloud). At cutover the Worker
   route moves from a custom domain to `academy.mlopsmena.com/*` with "fail open", and
   `A academy → 189.105.38.238` (proxied) becomes the fallback.
5. Generate the shared secret on the server (`openssl rand -hex 32`), store it with
   `sudo /opt/academy/bin/sync-env ORIGIN_SHARED_SECRET`, and add the **same** value as the Worker
   secret `ORIGIN_SHARED_SECRET`.

For nash2a.com (a separate zone) repeat 1–3 with `nash2a.com` / `*.nash2a.com`; its site file is
a stub until its app exists. A new domain: copy `sites-available/_template.conf`.

**What the Worker sends in origin mode** (`deploy/cloudflare/src/origin.ts`, with
`ACADEMY_BACKEND=origin`) on every request it forwards to `ORIGIN_URL`
(`https://academy-origin.mlopsmena.com`), keeping the method, path, query and body:
`X-Origin-Auth: <ORIGIN_SHARED_SECRET>` and `X-Academy-Client-IP: <cf-connecting-ip of the
visitor>`. It drops any copy of either header the visitor sent first, never follows redirects
(they go back to the browser) and skips Cloudflare's cache for the subrequest (the Worker's own
edge cache still applies). If the VPS can't answer (nginx 502/504, Cloudflare 52x, no answer in
time, or the secret missing on the Worker), visitors get a 503 page in English and Arabic with
`Retry-After`, and `/api` callers get the same as JSON. A test (`origin.test.ts`) checks the
header names against the nginx files here.

**Certbot is not used:** Cloudflare's Origin CA certificate lasts 15 years with nothing to renew,
and Let's Encrypt would need port 80 open to the whole internet. Certbot only makes sense for a
domain that is not behind Cloudflare (for example a separate video domain, if we ever add one).

## Cutover

Production keeps running on Cloudflare (with Neon) until every step below passes.

1. **Test on a copy:** `pg_dump` from Neon → `pg_restore` into the VPS Postgres. Start the stack
   with the current production tag and `JOBS_ENABLED=false`. Test through the temporary
   `academy-next` hostname: sign-up and login (rate limits per visitor), EN and AR pages,
   enrolment, a file upload, an email of each kind, an admin edit (page refresh), the calendar
   feed.
2. **Speed check:** load-test both. Targets: cached pages under 200 ms, signed-in pages under
   500 ms from Cairo. If the VPS is slower, fix it before switching.
3. **Restore drill** once on the VPS (see Backups).
4. **Switch, in a ~15-minute maintenance window:**
   1. maintenance mode on;
   2. final `pg_dump` from Neon → `pg_restore` on the VPS (clean);
   3. compare row counts of the main tables (users, enrolments, payments, certificates);
   4. deploy the Worker in origin mode (it now fetches `https://academy-origin.mlopsmena.com`
      with `X-Origin-Auth` and `X-Academy-Client-IP`; traffic goes to the VPS):
      - once, before the window, in GitHub → Settings → Environments → `production`: secret
        `ORIGIN_SHARED_SECRET` = the VPS value, and secret `REVALIDATE_TOKEN` = the VPS
        `REVALIDATE_TOKEN` (every release re-uploads both to the Worker; the API on the VPS
        calls the Worker's `/_internal/revalidate` with that token, and a mismatch answers 403,
        so admin edits would take up to 30 s to show);
      - in the window: GitHub variable `ACADEMY_BACKEND` = `origin` (optional `ORIGIN_URL`,
        default `https://academy-origin.mlopsmena.com`), then **Release to production** with
        the current tag: `gh workflow run release-production.yml --ref <tag> -f tag=<tag>`.
        The release refuses to run without `ORIGIN_SHARED_SECRET` in origin mode. (With
        Workers Builds: the same build variable on the Worker, then **Retry build**.);
      - or at once, without a release: Cloudflare → Workers & Pages → `mlops-academy` →
        Settings → Variables and Secrets → `ACADEMY_BACKEND` = `origin` → Deploy (a new
        version with only that change; no image is rebuilt). Set the GitHub variable too, or
        the next release puts `containers` back;
      - check: `curl -sI https://academy.mlopsmena.com/en` (200, `x-edge-cache`), sign in, an
        admin edit shows within seconds (otherwise the Worker logs a `revalidate:` warning).
        The cron trigger keeps firing but does nothing in origin mode, and the containers stay
        asleep (no request reaches them);
   5. `sync-env JOBS_ENABLED` → `true` and redeploy;
   6. maintenance mode off.
5. **Watch 48 hours** (Sentry, alerts, email delivery). **Rollback** any time in the first
   week: data written on the VPS meanwhile is dumped back to Neon first, then set the GitHub
   variable `ACADEMY_BACKEND` to `containers` (or delete it) and run **Release to production**
   with the current tag (at once: the dashboard variable back to `containers` → Deploy, or
   Cloudflare → Workers & Pages → `mlops-academy` → Deployments → roll back to the last
   containers version), and set `JOBS_ENABLED=false` here. The containers start on the first
   request (a cold start of up to ~20 s).
6. **Drop the containers** (done in the code on 2 Dec 2026, deployed with the next
   **Release to production**, target `cloudflare`): the `containers`, `durable_objects` and
   `triggers` blocks are gone from `wrangler.jsonc`, a `v2` migration deletes `ApiContainer` and
   `WebContainer`, `src/index.ts` has no container classes or `@cloudflare/containers`, and the
   origin is the only backend (`ACADEMY_BACKEND` is gone; a leftover `containers` value fails the
   deploy). After that release: check `wrangler containers list` is empty (delete what is left
   with `wrangler containers delete <id>`), delete the Worker secrets only the containers read
   (database, email, S3, seed, Google, Sentry: `wrangler secret delete <name>`), and delete the
   GitHub variable `ACADEMY_BACKEND`. Rollback to the containers is no longer possible from
   here on. **Still to do:** move the Worker from a custom domain to the route
   `academy.mlopsmena.com/*` with "fail open" (DNS step 4 above), move Cloudflare to the free
   Workers plan, delete the Neon project (kept 2 weeks as a fallback). Origin mode itself needs
   no Container, Durable Object, email binding or cron, so nothing else blocks the free plan;
   its limits are 100,000 requests a day (every request counts, assets and cache hits included)
   and 10 ms CPU per request (origin mode only copies headers and streams bodies).
