# The academy on the VPS

**Status: in progress.** These files prepare the move from Cloudflare Containers to our
Hostinger VPS (KVM 4, Paris: 4 vCPU, 16 GB RAM, 200 GB disk, 16 TB traffic a month, Ubuntu
26.04, Docker). Nothing in production uses them yet; the switch follows the checklist in
[Cutover](#cutover).

Rules for this move: **no extra cost** (the VPS is paid for 2 years; Cloudflare drops to its
free plan), **no slower than today** (we measure before switching), and **stay inside every
limit** of the server ([Limits](#limits)).

```
visitor → Cloudflare (DNS, WAF, edge cache, Worker) → Tunnel → VPS
VPS (/opt/academy, Docker Compose, no public ports):
   cloudflared ─┬─ web:3000  (Next.js)
                └─ api:4000  (NestJS) ── postgres:5432 (data volume)
   api → R2 (files) · Resend / Brevo / Mailjet (email, free tiers)
```

## Files

| File                                          | What it is                                                                                                                                            |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compose.yml`                                 | postgres, api, web, cloudflared, with memory and CPU limits and health checks. **No published ports**: Docker-published ports bypass the ufw firewall |
| `env.example`                                 | Every setting, with comments. The real file is `/opt/academy/.env` (root, mode 600, never committed)                                                  |
| `bin/deploy`                                  | Deploy a tag, `rollback`, `status`. Waits for the containers to be healthy                                                                            |
| `bin/deploy-from-ssh`                         | Forced command for the CI deploy key (it can only run `deploy`)                                                                                       |
| `bin/sync-env`                                | Sets secrets in `.env` from hidden prompts; never prints them                                                                                         |
| `backup/db-backup.sh`, `backup/db-restore.sh` | Daily encrypted database backups to Google Drive (plus the last 3 on the server); restore and drill                                                   |
| `monitor/health.sh`                           | Server health check every 5 minutes, emails Aya and Hossam                                                                                            |
| `systemd/*`                                   | Timers: backup (daily 01:00 UTC), health (5 min), image clean-up (weekly)                                                                             |

## Layout on the server

```
/opt/academy/
  compose.yml  .env (600)  .deploy.env (current tag)  .deploy.previous
  bin/deploy  bin/deploy-from-ssh  bin/sync-env
  backup/db-backup.sh  backup/db-restore.sh  backup/age-recipient.txt  backup/rclone.conf (600)
  backup/local/ (700: last 3 encrypted dumps)  backup/last-success
  monitor/health.sh
```

## First-time setup (once, over SSH as `aya` or `hossam`)

1. **Files:** copy this folder to `/opt/academy` (`sudo install -d -m 755 /opt/academy`, then
   `sudo cp -r deploy/vps/* /opt/academy/`), `sudo cp env.example /opt/academy/.env`,
   `sudo chmod 600 /opt/academy/.env`.
2. **Secrets:** `sudo /opt/academy/bin/sync-env --missing` and paste each value from the
   GitHub `production` environment or the provider dashboards. Generate the new ones:
   `POSTGRES_PASSWORD` (`openssl rand -base64 32 | tr -d '/+=' | head -c 40`), and put the same
   password into `DATABASE_URL` and `DIRECT_DATABASE_URL`.
3. **Pull access to the images:** create a GitHub token with only `read:packages`, then
   `sudo docker login ghcr.io -u <github user>` and paste it.
4. **Tunnel:** in Cloudflare Zero Trust → Networks → Tunnels, create `academy-vps` and copy its
   token into `TUNNEL_TOKEN`. Public hostnames (protected with an Access service token, plan
   section 2): `origin-web.mlopsmena.com → http://web:3000`, `origin-api.mlopsmena.com → http://api:4000`.
5. **Deploy user** (for CI):
   ```
   sudo adduser --disabled-password --gecos "" deploy
   echo 'deploy ALL=(root) NOPASSWD: /opt/academy/bin/deploy *' | sudo tee /etc/sudoers.d/academy-deploy
   sudo chmod 440 /etc/sudoers.d/academy-deploy && sudo visudo -cf /etc/sudoers.d/academy-deploy
   # in /home/deploy/.ssh/authorized_keys (mode 600, owner deploy):
   command="/opt/academy/bin/deploy-from-ssh",restrict ssh-ed25519 AAAA...  github-deploy
   ```
   Add `deploy` to `AllowUsers` in `/etc/ssh/sshd_config.d/00-hardening.conf`. That key can run
   `deploy <tag>`, `deploy rollback` and `deploy status`, nothing else (no shell, no forwarding).
6. **Timers:** `sudo cp /opt/academy/systemd/* /etc/systemd/system/`, then
   `sudo systemctl daemon-reload && sudo systemctl enable --now academy-health.timer academy-db-backup.timer academy-docker-prune.timer`.
   Also `sudo apt install age rclone vnstat`.
7. **First start:** `sudo /opt/academy/bin/deploy <current production tag>`.

## Everyday use

| Task             | Command                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| What is running  | `sudo /opt/academy/bin/deploy status`                                                                                        |
| Deploy a release | Normally CI (after an approver approves the `production` environment); by hand: `sudo /opt/academy/bin/deploy v2026.11.29-1` |
| Roll back        | `sudo /opt/academy/bin/deploy rollback` (previous tag; images stay in GHCR)                                                  |
| Change a secret  | `sudo /opt/academy/bin/sync-env NAME`, then redeploy the current tag                                                         |
| Logs             | `cd /opt/academy && sudo docker compose logs -f --tail 100 api`                                                              |
| Stop / start     | `sudo docker compose -f /opt/academy/compose.yml stop` / `start`                                                             |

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

| Limit   | Value                                                                             | How we stay inside it                                                                                                                                     |
| ------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CPU     | 4 vCPU. Hostinger throttles a VPS whose CPU stays high for more than ~180 minutes | Per-container limits: postgres 1, api 1, web 1, cloudflared 0.25. Alert at 70% average over 30 min. Heavy jobs for other apps (Whisper) get their own cap |
| RAM     | 16 GB                                                                             | postgres 2 GB, api 1.5 GB, web 1 GB, cloudflared 128 MB: ~4.6 GB for the academy, the rest for the other apps. Alert at 85%                               |
| Disk    | 200 GB                                                                            | Docker logs capped at 3 × 10 MB per container, weekly image prune, backups go to Google Drive (only the last 3 stay on the server). Alert at 80%          |
| Traffic | 16 TB a month                                                                     | Pages and assets are cached by Cloudflare; videos are not served from here unless decided later. Alert at 50%                                             |
| Network | Hostinger doesn't publish the port speed                                          | Everything cacheable is served from Cloudflare's edge, not the VPS                                                                                        |

## Security

- No public ports besides SSH: the tunnel dials out, and the server's IP stays behind
  Cloudflare. Never add `ports:` to `compose.yml` (Docker bypasses ufw).
- SSH: keys only, no root login, `AllowUsers` lists who may log in; the CI key is a forced
  command for `deploy` only.
- Postgres is only on the internal Docker network.
- Secrets live only in `/opt/academy/.env` (600) and the GitHub `production` environment.
  Backups are encrypted, and the decryption key is not on the server.
- Automatic security updates, with a reboot at 02:00 UTC when one needs it (containers come
  back by themselves).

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
   4. deploy the Worker in origin mode (traffic now goes to the VPS);
   5. `sync-env JOBS_ENABLED` → `true` and redeploy;
   6. maintenance mode off.
5. **Watch 48 hours** (Sentry, alerts, email delivery). **Rollback** any time in the first
   week: redeploy the previous Worker (containers) and set `JOBS_ENABLED=false` here; data
   written on the VPS meanwhile is dumped back to Neon first.
6. **After a stable week:** remove the containers from `wrangler.jsonc`, move Cloudflare to the
   free Workers plan, delete the Neon project (kept 2 weeks as a fallback).
