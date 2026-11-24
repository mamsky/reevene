#!/usr/bin/env bash
#
# Hardens a fresh Ubuntu host that runs the Reevene stack.
#
# Every step is idempotent, so re-running after a partial failure is safe. The
# one step that can cost an operator the machine is disabling SSH password
# authentication, so it is gated behind a preflight that proves an authorised
# key is already in place. The gate runs before anything is changed: a host
# with no key ends up completely untouched rather than half-hardened.
#
# Manual prerequisites and the rollback path are in docs/HOST-HARDENING.md.
set -euo pipefail

AUTH_KEYS="${REEVEE_AUTH_KEYS:-/root/.ssh/authorized_keys}"
SSHD_CONF_DIR="${REEVEE_SSHD_CONF_DIR:-/etc/ssh/sshd_config.d}"
SSHD_CONF="$SSHD_CONF_DIR/99-hardening.conf"
AUTO_UPGRADES_CONF="/etc/apt/apt.conf.d/20auto-upgrades"

DRY_RUN=0

usage() {
  cat <<'USAGE'
usage: sudo bash scripts/harden-host.sh [--dry-run]

  --dry-run   print every command instead of running it
USAGE
}

log() { printf 'harden-host: %s\n' "$*"; }
die() { printf 'harden-host: %s\n' "$*" >&2; exit 1; }

# Every mutating call goes through here so --dry-run is an accurate preview
# rather than a separate code path that can drift from the real one.
run() {
  if [ "$DRY_RUN" -eq 1 ]; then
    printf '  would run: %s\n' "$*"
    return 0
  fi
  "$@"
}

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      die "unknown argument: $arg"
      ;;
  esac
done

log "step 1/6: checking for root"
if [ "$(id -u)" -ne 0 ]; then
  die "must run as root (try: sudo bash scripts/harden-host.sh)"
fi

log "step 2/6: preflight — an authorised SSH key must exist before passwords are disabled"
if [ ! -s "$AUTH_KEYS" ]; then
  cat >&2 <<EOF
harden-host: refusing to run, $AUTH_KEYS is missing or empty.

  Password authentication is the only way into this host right now. Writing the
  hardening config would lock you out on the next connection, so nothing has
  been changed.

  Do this first, then re-run:
    1. on your workstation:        ssh-keygen -t ed25519 -C reevene-vps
    2. copy the public key over:   ssh-copy-id root@<host>
    3. open a SECOND terminal and confirm the key works:  ssh root@<host>
    4. only then re-run this script.

  Full runbook: docs/HOST-HARDENING.md
EOF
  exit 1
fi
log "preflight ok: $AUTH_KEYS is present and non-empty"

log "step 3/6: firewall"
if ! command -v ufw >/dev/null 2>&1; then
  log "installing ufw"
  run apt-get update -qq
  run apt-get install -y ufw
fi

# Rules are added before enabling: enabling first would drop the operator's own
# SSH session on the default-deny policy.
run ufw default deny incoming
run ufw default allow outgoing
run ufw allow 22/tcp
run ufw allow 80/tcp
run ufw allow 443/tcp
run ufw --force enable
run ufw status verbose

log "step 4/6: ssh daemon"
read -r -d '' SSHD_SETTINGS <<'EOF' || true
PasswordAuthentication no
PermitRootLogin prohibit-password
KbdInteractiveAuthentication no
MaxAuthTries 3
ClientAliveInterval 300
EOF

existing=""
if [ -f "$SSHD_CONF" ]; then
  existing="$(cat "$SSHD_CONF")"
fi

if [ "$existing" = "$SSHD_SETTINGS" ]; then
  log "$SSHD_CONF is already up to date"
elif [ "$DRY_RUN" -eq 1 ]; then
  log "would write $SSHD_CONF"
else
  mkdir -p "$SSHD_CONF_DIR"
  # Written to a temp file and renamed so sshd never reads a half-written
  # include on a host where it is reloaded by something else.
  tmp_file="$(mktemp "$SSHD_CONF.XXXXXX")"
  printf '%s\n' "$SSHD_SETTINGS" >"$tmp_file"
  chmod 644 "$tmp_file"
  mv "$tmp_file" "$SSHD_CONF"
  log "wrote $SSHD_CONF"
fi

if [ "$DRY_RUN" -eq 1 ]; then
  log "would validate with 'sshd -t' and reload the daemon"
else
  # sshd -t refuses to parse anything when its privilege-separation directory is
  # absent, which fails validation for a reason that has nothing to do with the
  # config being written. systemd normally creates it; a container or a
  # freshly-booted host may not have it yet.
  mkdir -p /run/sshd
  if ! sshd -t; then
    rm -f "$SSHD_CONF"
    die "sshd rejected the generated config; removed $SSHD_CONF and left the running daemon untouched"
  fi
  # /run/systemd/system only exists while systemd is actually PID 1, so this
  # tells a real host apart from a container where the reload cannot work.
  if [ -d /run/systemd/system ]; then
    # Debian/Ubuntu call the unit "ssh", RHEL-derived call it "sshd".
    systemctl reload ssh 2>/dev/null || systemctl reload sshd
    log "sshd config validated and reloaded"
  else
    log "sshd config validated; no systemd here, so reload it yourself: systemctl reload ssh"
  fi
fi

log "step 5/6: automatic security updates"
if ! dpkg -s unattended-upgrades >/dev/null 2>&1; then
  log "installing unattended-upgrades"
  run apt-get install -y unattended-upgrades
fi

if [ "$DRY_RUN" -eq 1 ]; then
  log "would enable the periodic upgrade job in $AUTO_UPGRADES_CONF"
elif grep -qs 'Unattended-Upgrade "1"' "$AUTO_UPGRADES_CONF"; then
  log "$AUTO_UPGRADES_CONF already enables unattended upgrades"
else
  printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' \
    >"$AUTO_UPGRADES_CONF"
  log "enabled unattended upgrades in $AUTO_UPGRADES_CONF"
fi

log "step 6/6: docker exposure"
# Expected end state, not something this script changes: docker-compose.prod.yml
# publishes 80/443 on the caddy service only. The app and mysql services have no
# ports mapping, so they are reachable only over the internal compose network.
# Docker inserts its own iptables chains that bypass ufw for published ports, so
# "ufw denies 3000" is NOT what keeps the app private — the absence of a ports
# mapping is. Verify with the commands below rather than trusting ufw.

cat <<'CHECKLIST'

harden-host: verification checklist
  1. ufw status verbose
       Status: active
       Default: deny (incoming), allow (outgoing)
       three ALLOW rules: 22/tcp, 80/tcp, 443/tcp
  2. sshd -T | grep -i passwordauthentication
       passwordauthentication no
  3. ss -tlnp | grep -E ':(3306|3000)'
       no output — neither database nor app port is published
  4. docker compose -f docker-compose.prod.yml ps
       mysql and app show no host port; caddy shows 0.0.0.0:80 and :443
  5. keep your current SSH session open until step 3 of the runbook passes in a
     SECOND terminal

CHECKLIST

log "done"
