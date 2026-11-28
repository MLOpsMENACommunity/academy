#!/usr/bin/env bash
# Restores a backup made by db-backup.sh: downloads it from Google Drive (or uses the local
# quick-restore copy) and decrypts it with the age PRIVATE key, which is not kept on the
# server: Aya pastes it when asked (read from the terminal, never written to disk).
#
#   sudo /opt/academy/backup/db-restore.sh --list                       # backups on Drive and local
#   sudo /opt/academy/backup/db-restore.sh academy-daily-...dump.age      # restore into a TEST db
#   sudo /opt/academy/backup/db-restore.sh academy-daily-...dump.age --into-production
#
# Default target is a scratch database `academy_restore_test` (the monthly restore drill, README):
# production is only overwritten with --into-production, after stopping api and web.
set -euo pipefail
ROOT=${ACADEMY_ROOT:-/opt/academy}
export RCLONE_CONFIG=${RCLONE_CONFIG:-$ROOT/backup/rclone.conf}
SOURCE=${RESTORE_SOURCE:-gdrive:academy-backups}
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/compose.yml" --env-file "$ROOT/.env" --env-file "$ROOT/.deploy.env")

LOCAL_DIR="$ROOT/backup/local"
if [ "${1:-}" = --list ]; then
  echo "Google Drive ($SOURCE):"; rclone lsl "$SOURCE" | sort -k2,3
  echo "Local ($LOCAL_DIR):"; ls -l "$LOCAL_DIR" 2>/dev/null || true
  exit 0
fi
name=${1:?usage: db-restore.sh <backup name> [--into-production] | --list}
target=academy_restore_test
[ "${2:-}" = --into-production ] && target=production

work=$(mktemp -d /var/tmp/academy-restore.XXXX); trap 'rm -rf "$work"' EXIT
if [ -f "$LOCAL_DIR/$name" ]; then cp "$LOCAL_DIR/$name" "$work/$name"; else rclone copyto "$SOURCE/$name" "$work/$name"; fi
read -r -s -p "age private key (AGE-SECRET-KEY-...): " key; echo
age -d -i <(printf '%s\n' "$key") -o "$work/db.dump" "$work/$name"
unset key

if [ "$target" = production ]; then
  read -r -p "This REPLACES the production database. Type RESTORE to continue: " ok
  [ "$ok" = RESTORE ] || { echo cancelled; exit 1; }
  "${COMPOSE[@]}" stop api web
  db_args='-d "$POSTGRES_DB" --clean --if-exists'
else
  # shellcheck disable=SC2016
  "${COMPOSE[@]}" exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --if-exists academy_restore_test && createdb -U "$POSTGRES_USER" academy_restore_test'
  db_args='-d academy_restore_test'
fi
# shellcheck disable=SC2016
"${COMPOSE[@]}" exec -T postgres sh -c "pg_restore -U \"\$POSTGRES_USER\" $db_args --no-owner --exit-on-error" < "$work/db.dump"
# shellcheck disable=SC2016
"${COMPOSE[@]}" exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" ${db_args%% --clean*} -Atc \"select 'users', count(*) from \\\"User\\\" union all select 'enrollments', count(*) from \\\"Enrollment\\\"\""
[ "$target" = production ] && "${COMPOSE[@]}" start api web
echo "Restored $name into $target."
