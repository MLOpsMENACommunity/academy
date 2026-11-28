#!/usr/bin/env bash
# Server health check (systemd: academy-health.timer, every 5 minutes). Reads only local
# numbers (no requests to the website, so it adds no load) and emails ALERT_EMAILS when:
#
#   - CPU above 70% on average over the last 30 minutes (Hostinger slows down a VPS whose CPU
#     stays high for more than 180 minutes, so we warn long before that)
#   - RAM above 85%, disk above 80%
#   - a container is unhealthy, stopped or restarting
#   - the last database backup is older than 26 hours or incomplete
#   - this month's outgoing traffic is above 50% of the 16 TB allowance (needs vnstat)
#
# One email per problem per 6 hours, and one "resolved" email when it clears. The email goes
# straight to a free provider's API (Brevo or Resend, ALERT_PROVIDER), with a dedicated key.
set -euo pipefail

ROOT=${ACADEMY_ROOT:-/opt/academy}
STATE_DIR=${HEALTH_STATE_DIR:-/var/lib/academy-health}
mkdir -p "$STATE_DIR"
# shellcheck disable=SC1091
set -a; . "$ROOT/.env"; set +a

CPU_LIMIT=${CPU_LIMIT:-70}
RAM_LIMIT=${RAM_LIMIT:-85}
DISK_LIMIT=${DISK_LIMIT:-80}
BACKUP_MAX_AGE_S=${BACKUP_MAX_AGE_S:-93600}   # 26 h
TRAFFIC_LIMIT_GB=${TRAFFIC_LIMIT_GB:-8000}    # 50% of 16 TB
REPEAT_S=21600                                # 6 h

problems=()

# CPU: keep one sample per run (5 min) and average the last 6 (30 min).
read -r _ u n s i w q sq st _ < /proc/stat
total=$((u + n + s + i + w + q + sq + st)); idle=$((i + w))
prev=$(cat "$STATE_DIR/cpu.prev" 2>/dev/null || echo "0 0")
echo "$total $idle" > "$STATE_DIR/cpu.prev"
read -r ptotal pidle <<< "$prev"
if [ "$ptotal" -gt 0 ] && [ "$total" -gt "$ptotal" ]; then
  busy=$(( (100 * ((total - ptotal) - (idle - pidle))) / (total - ptotal) ))
  { tail -n 5 "$STATE_DIR/cpu.samples" 2>/dev/null || true; echo "$busy"; } > "$STATE_DIR/cpu.samples.new"
  mv "$STATE_DIR/cpu.samples.new" "$STATE_DIR/cpu.samples"
  if [ "$(wc -l < "$STATE_DIR/cpu.samples")" -ge 6 ]; then
    avg=$(awk '{s+=$1} END {printf "%d", s/NR}' "$STATE_DIR/cpu.samples")
    [ "$avg" -gt "$CPU_LIMIT" ] && problems+=("cpu|CPU averaged ${avg}% over the last 30 minutes (limit ${CPU_LIMIT}%). Hostinger throttles after ~3 hours of high CPU.")
  fi
fi

ram=$(awk '/MemTotal/ {t=$2} /MemAvailable/ {a=$2} END {printf "%d", 100*(t-a)/t}' /proc/meminfo)
[ "$ram" -gt "$RAM_LIMIT" ] && problems+=("ram|RAM is ${ram}% used (limit ${RAM_LIMIT}%).")

disk=$(df --output=pcent / | tail -1 | tr -dc '0-9')
[ "$disk" -gt "$DISK_LIMIT" ] && problems+=("disk|Disk is ${disk}% full (limit ${DISK_LIMIT}%). Try: docker image prune -a --filter until=168h")

while read -r name state; do
  case "$state" in healthy|running) ;; *) problems+=("container-$name|Container $name is $state.") ;; esac
done < <(docker ps -a --filter label=com.docker.compose.project=academy \
  --format '{{.Names}} {{if .State}}{{.State}}{{end}}' | while read -r n s; do
    h=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$n"); echo "$n ${h:-$s}"; done)

if [ -f "$ROOT/backup/last-success" ]; then
  read -r ts _ _ < "$ROOT/backup/last-success"
  age=$(( $(date +%s) - ts ))
  [ "$age" -gt "$BACKUP_MAX_AGE_S" ] && problems+=("backup|Last database backup on Google Drive is $((age / 3600)) hours old.")
  [ -f "$ROOT/backup/last-success.partial" ] && problems+=("backup-drive|The last backup could not be uploaded to Google Drive (only the local copy exists). Check rclone: journalctl -u academy-db-backup -n 30")
else
  problems+=("backup|No database backup has run yet.")
fi

if command -v vnstat >/dev/null; then
  tx=$(vnstat --oneline b 2>/dev/null | awk -F';' '{print $10}')
  if [ -n "$tx" ] && [ "$((tx / 1000000000))" -gt "$TRAFFIC_LIMIT_GB" ]; then
    problems+=("traffic|Outgoing traffic this month is $((tx / 1000000000)) GB (alert at ${TRAFFIC_LIMIT_GB} GB of 16 TB).")
  fi
fi

send() {   # subject, text
  [ -n "${ALERT_EMAILS:-}" ] && [ -n "${ALERT_API_KEY:-}" ] || { echo "alert (not sent, ALERT_* unset): $1"; return; }
  local to_json from_name from_email
  to_json=$(printf '%s' "$ALERT_EMAILS" | awk -F',' '{for(i=1;i<=NF;i++){gsub(/ /,"",$i); printf "%s{\"email\":\"%s\"}", (i>1?",":""), $i}}')
  from_email=$(printf '%s' "$ALERT_FROM" | sed -n 's/.*<\(.*\)>.*/\1/p'); from_email=${from_email:-$ALERT_FROM}
  from_name=$(printf '%s' "$ALERT_FROM" | sed -n 's/ *<.*//p')
  local subject=$1 text=$2 body
  text=${text//\\/\\\\}; text=${text//\"/\\\"}; text=${text//$'\n'/\\n}
  case "${ALERT_PROVIDER:-brevo}" in
    brevo)
      body="{\"sender\":{\"name\":\"${from_name:-Academy alerts}\",\"email\":\"$from_email\"},\"to\":[$to_json],\"subject\":\"$subject\",\"textContent\":\"$text\"}"
      curl -fsS -m 20 https://api.brevo.com/v3/smtp/email -H "api-key: $ALERT_API_KEY" \
        -H 'content-type: application/json' -d "$body" >/dev/null ;;
    resend)
      body="{\"from\":\"$ALERT_FROM\",\"to\":[$(printf '%s' "$ALERT_EMAILS" | awk -F',' '{for(i=1;i<=NF;i++){gsub(/ /,"",$i); printf "%s\"%s\"", (i>1?",":""), $i}}')],\"subject\":\"$subject\",\"text\":\"$text\"}"
      curl -fsS -m 20 https://api.resend.com/emails -H "Authorization: Bearer $ALERT_API_KEY" \
        -H 'content-type: application/json' -d "$body" >/dev/null ;;
  esac
}

now=$(date +%s)
active=" "
for p in "${problems[@]}"; do
  key=${p%%|*}; msg=${p#*|}; active+="$key "
  last=$(cat "$STATE_DIR/alert.$key" 2>/dev/null || echo 0)
  if [ $((now - last)) -ge "$REPEAT_S" ]; then
    send "[academy server] $msg" "$msg

Server: $(hostname), $(date -u '+%Y-%m-%d %H:%M UTC')
CPU (30 min avg): ${avg:-n/a}%  RAM: ${ram}%  Disk: ${disk}%
Check: ssh aya@<server>  then  sudo /opt/academy/bin/deploy status" && echo "$now" > "$STATE_DIR/alert.$key"
  fi
done
# Problems that cleared: send one "resolved" email and forget them.
for f in "$STATE_DIR"/alert.*; do
  [ -e "$f" ] || continue
  key=${f##*/alert.}
  case "$active" in *" $key "*) ;; *) send "[academy server] resolved: $key" "No longer a problem: $key ($(date -u '+%Y-%m-%d %H:%M UTC'))." || true; rm -f "$f" ;; esac
done
echo "health: ${#problems[@]} problem(s); cpu30=${avg:-n/a}% ram=${ram}% disk=${disk}%"
