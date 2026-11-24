# Host hardening

How to harden a fresh Ubuntu VPS that runs the Reevene stack, and how to undo it.

Everything here is executed by `scripts/harden-host.sh`. This document exists so
you can read what the script will do before it does it, and so you have a way
back if a step goes wrong.

## Before you start

The script disables SSH password authentication. If you run it before an SSH key
works, the next connection attempt is refused and you are locked out of your own
server. The script refuses to proceed in that case, but do the four steps below
first anyway — do not rely on the guard as your only protection.

### 1. Create a non-root sudo user

Root logins over SSH are restricted to key-only by this script, so day-to-day
work should happen as a normal user.

```bash
adduser deploy
usermod -aG sudo deploy
```

### 2. Copy your SSH key

From your workstation, not the server:

```bash
ssh-keygen -t ed25519 -C reevene-vps          # skip if you already have a key
ssh-copy-id root@<server-ip>
ssh-copy-id deploy@<server-ip>
```

`ssh-copy-id` appends the public key to `~/.ssh/authorized_keys` on the server.
The script checks `/root/.ssh/authorized_keys` specifically, because that is the
account `PermitRootLogin prohibit-password` governs.

### 3. Prove the key works, in a second terminal

**Keep your current session open.** Open a new terminal and connect:

```bash
ssh root@<server-ip>
```

If that prompts for a password instead of logging straight in, the key is not
installed and you must not continue. Fix it before running the script.

### 4. Run the hardening script

```bash
sudo bash scripts/harden-host.sh --dry-run   # preview, changes nothing
sudo bash scripts/harden-host.sh
```

`--dry-run` prints every command it would run. It is the same code path, so the
preview cannot drift from what the real run does.

## What the script does

| Step | Action | Why |
| --- | --- | --- |
| 1 | Refuses to run unless `id -u` is 0 | `ufw` and `sshd_config.d` need root; failing early beats failing halfway |
| 2 | Refuses to run unless `/root/.ssh/authorized_keys` is non-empty | This is the lockout guard. Nothing is changed when it fires |
| 3 | Installs `ufw`, sets `deny incoming` / `allow outgoing`, allows 22, 80, 443, enables | Only SSH, HTTP and HTTPS are reachable. Ports 3000 and 3306 are never opened |
| 4 | Writes `/etc/ssh/sshd_config.d/99-hardening.conf`, validates with `sshd -t`, reloads | Disables password auth, restricts root to keys, limits auth attempts and idle sessions |
| 5 | Installs `unattended-upgrades` and enables the periodic job | Security patches install without an operator remembering to |
| 6 | Prints a verification checklist | A run that reports success but was never checked is not evidence |

### Firewall rules are added before `ufw` is enabled

Enabling `ufw` first, on a host with the default-deny policy and no rules yet,
drops the SSH connection that is running the script. The order in the script is
deliberate: defaults, then the three allow rules, then `--force enable`.

### The SSH config is written atomically

The file is written to a temp file in the same directory, `chmod 644`, then
renamed into place. `sshd` reloads on inotify on some systems and could
otherwise read a half-written include. If `sshd -t` rejects the result, the
script deletes the file and exits non-zero, leaving the running daemon on its
previous, working config.

`mkdir -p /run/sshd` runs before validation because `sshd -t` fails with
`Missing privilege separation directory` when that path is absent, which would
report a config problem that does not exist.

### Docker bypasses `ufw`

This is the part that surprises people. Docker inserts its own `iptables` chains
and processes them before `ufw`'s, so a container port published with
`-p 3000:3000` is reachable from the internet **even though `ufw` denies 3000**.

`ufw` therefore is not what keeps the app private. `docker-compose.prod.yml`
keeps it private by not publishing a port at all: `mysql` and `app` have no
`ports:` mapping, so they exist only on the internal compose network. Only
`caddy` publishes 80 and 443. Verify with `ss -tlnp`, not with `ufw status`.

## Verifying the result

```bash
sudo ufw status verbose
# Status: active
# Default: deny (incoming), allow (outgoing), deny (routed)
# 22/tcp, 80/tcp, 443/tcp ALLOW IN — and nothing else

sudo sshd -T | grep -iE 'passwordauthentication|permitrootlogin'
# passwordauthentication no
# permitrootlogin without-password

ss -tlnp | grep -E ':(3306|3000)'
# no output

docker compose -f docker-compose.prod.yml ps
# mysql and app show no host port; caddy shows 0.0.0.0:80 and :443
```

`permitrootlogin without-password` is how `sshd -T` renders the
`PermitRootLogin prohibit-password` directive. They mean the same thing.

## Rolling back

Every change is reversible. Run these as root.

### Re-enable SSH password authentication

```bash
sudo rm -f /etc/ssh/sshd_config.d/99-hardening.conf
sudo sshd -t && sudo systemctl reload ssh
```

That restores whatever `/etc/ssh/sshd_config` said before, which on a stock
Ubuntu image is `PasswordAuthentication yes`. Confirm with
`sudo sshd -T | grep -i passwordauthentication`.

If you also want root password logins back — not recommended — remove the
`PermitRootLogin` line from `/etc/ssh/sshd_config.d/*.conf` and reload again.

### Disable the firewall

```bash
sudo ufw disable
```

This flushes the rules and stops `ufw` starting at boot. To remove it entirely:
`sudo apt-get remove --purge ufw`.

### Disable unattended upgrades

```bash
sudo rm -f /etc/apt/apt.conf.d/20auto-upgrades
sudo systemctl stop unattended-upgrades
```

### Full escape hatch

If SSH is already broken and you still have console access through your
provider's web panel, mount the filesystem and delete
`/etc/ssh/sshd_config.d/99-hardening.conf`, then reboot.

## Why not change the SSH port here

Changing the port and disabling password auth in the same run means a single
mistake locks you out with no fallback. If you want a non-default port, do it as
a separate change, verify a login works, and only then continue.
