#!/usr/bin/env bash
# Daily database backup (systemd: academy-db-backup.timer, 01:00 UTC = 03:00 Cairo).
#
#   1. pg_dump -Fc from the `postgres` container (consistent snapshot, no downtime)
#   2. encrypt with age to the public key in /opt/academy/backup/age-recipient.txt (the private
#      key is NOT on this server: Aya keeps it offline, README "Backups")
#   3. upload with rclone to Google Drive (gdrive:academy-backups, scope drive.file), check the
#      size, keep 14 daily + 8 weekly (Sunday) copies there
#   4. keep the last 3 dumps on this disk too (/opt/academy/backup/local, root-only) for a
#      quick restore
#   5. write /opt/academy/backup/last-success for the health check
#
# Costs nothing: Google Drive is Aya's existing storage. No Cloudflare (R2) involved.
set -euo pipefail

ROOT=${ACADEMY_ROOT:-/opt/academy}
BACKUP_DIR="$ROOT/backup"
WORK=$(mktemp -d /var/tmp/academy-backup.XXXX)
trap 'rm -rf "$WORK"' EXIT
GDRIVE_DEST=${GDRIVE_DEST:-gdrive:academy-backups}
LOCAL_DIR="$BACKUP_DIR/local"
KEEP_LOCAL=${KEEP_LOCAL:-3}
KEEP_DAILY=${KEEP_DAILY:-14}
KEEP_WEEKLY=${KEEP_WEEKLY:-8}
export RCLONE_CONFIG=${RCLONE_CONFIG:-$BACKUP_DIR/rclone.conf}

log() { echo "backup: $*"; }
die() { echo "backup: FAILED: $*" >&2; exit 1; }

RECIPIENT="$BACKUP_DIR/age-recipient.txt"
[ -s "$RECIPIENT" ] || die "$RECIPIENT is missing (the age public key, README \"Backups\")"
command -v age >/dev/null || die "age is not installed (apt install age)"
command -v rclone >/dev/null || die "rclone is not installed (apt install rclone)"

stamp=$(date -u +%Y-%m-%dT%H%MZ)
kind=daily
[ "$(date -u +%u)" = 7 ] && kind=weekly
name="academy-$kind-$stamp.dump.age"

# shellcheck disable=SC2016 # expanded inside the container
docker compose --project-directory "$ROOT" -f "$ROOT/compose.yml" --env-file "$ROOT/.env" \
  --env-file "$ROOT/.deploy.env" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner' \
  | age -R "$RECIPIENT" -o "$WORK/$name"

size=$(stat -c %s "$WORK/$name")
[ "$size" -gt 1024 ] || die "dump is suspiciously small ($size bytes)"
log "dump $name ($size bytes)"

# Local quick-restore copy (last KEEP_LOCAL dumps, root-only).
install -d -m 700 "$LOCAL_DIR"
install -m 600 "$WORK/$name" "$LOCAL_DIR/$name"
find "$LOCAL_DIR" -maxdepth 1 -name 'academy-*.dump.age' -printf '%f\n' | sort | head -n "-$KEEP_LOCAL" \
  | while read -r old; do rm -f "$LOCAL_DIR/$old"; done

if rclone copyto "$WORK/$name" "$GDRIVE_DEST/$name" --retries 3 \
   && [ "$(rclone size --json "$GDRIVE_DEST/$name" | sed -n 's/.*"bytes":\([0-9]*\).*/\1/p')" = "$size" ]; then
  log "uploaded to $GDRIVE_DEST"
else
  printf '%s %s %s drive=failed\n' "$(date -u +%s)" "$name" "$size" > "$BACKUP_DIR/last-success.partial"
  die "upload to $GDRIVE_DEST failed or size mismatch (a local copy is in $LOCAL_DIR)"
fi
# Retention on Drive: keep the newest N of each kind (names sort by time).
for k in daily:"$KEEP_DAILY" weekly:"$KEEP_WEEKLY"; do
  rclone lsf "$GDRIVE_DEST" --include "academy-${k%%:*}-*.dump.age" | sort | head -n "-${k##*:}" \
    | while read -r old; do rclone deletefile "$GDRIVE_DEST/$old" && log "removed old $old from Drive"; done
done

printf '%s %s %s drive=ok\n' "$(date -u +%s)" "$name" "$size" > "$BACKUP_DIR/last-success"
rm -f "$BACKUP_DIR/last-success.partial"
log "done"
