#!/usr/bin/env bash
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo'; exit 1; }
source_dir=$(cd "$(dirname "$0")/.." && pwd)
[[ -f $source_dir/dist/index.html ]] || { echo "Run ddev build first"; exit 1; }
web_root=${WEB_ROOT:-/var/www/codegames}
image=$(cat "$source_dir/deploy/runtime-image.txt")
for command in docker git flock sudo; do command -v "$command" >/dev/null; done
id codegames >/dev/null 2>&1 || useradd --system --home /var/lib/codegames --create-home --shell /usr/sbin/nologin codegames
install -d -m 755 /opt/codegames/bin /opt/codegames/releases /etc/codegames
install -d -o codegames -g codegames -m 755 /var/lib/codegames /var/lib/codegames/published /var/lib/codegames/published/runs
# Install a reviewed immutable engine release. Hourly fetches read strategy blobs only.
release=$(git -C "$source_dir" rev-parse HEAD)
release_dir="/opt/codegames/releases/$release"
if [[ ! -d $release_dir ]]; then
 install -d -m 755 "$release_dir"
 git -C "$source_dir" archive HEAD | tar -x -C "$release_dir"
 cp -R "$source_dir/dist" "$release_dir/dist"
 chown -R root:root "$release_dir"
fi
ln -sfn "$release_dir" /opt/codegames/current
printf 'CODEGAMES_ENGINE_RELEASE=%s\n' "$release" > /etc/codegames/runtime.env
/usr/bin/docker pull "$image"
container=$(/usr/bin/docker create "$image")
trap '/usr/bin/docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
/usr/bin/docker cp "$container:/usr/local/bin/node" /opt/codegames/bin/node
chmod 755 /opt/codegames/bin/node
/opt/codegames/bin/node --version
install -m 644 "$source_dir/deploy/runtime-image.txt" /etc/codegames/runtime-image.txt
install -m 755 "$source_dir/deploy/codegames-bot" /usr/local/sbin/codegames-bot
if [[ ! -e /etc/codegames/config.json ]]; then install -m 644 "$source_dir/deploy/config.example.json" /etc/codegames/config.json; fi
printf '%s\n' 'codegames ALL=(root) NOPASSWD: /usr/local/sbin/codegames-bot ""' > /etc/sudoers.d/codegames-bot
chmod 440 /etc/sudoers.d/codegames-bot
visudo -cf /etc/sudoers.d/codegames-bot
install -m 644 "$source_dir/deploy/systemd/codegames.service" /etc/systemd/system/codegames.service
install -m 644 "$source_dir/deploy/systemd/codegames.timer" /etc/systemd/system/codegames.timer
install -d -m 755 "$web_root"
# Build with DDEV before installing. Existing run data is stored outside the webroot.
[[ -f $source_dir/dist/index.html ]] || { echo 'Run ddev build first'; exit 1; }
cp -R "$source_dir/dist/." "$web_root/"
chown -R root:root "$web_root"
find "$web_root" -type d -exec chmod 755 {} +
find "$web_root" -type f -exec chmod 644 {} +
if [[ ! -f /etc/codegames/admin-auth.json ]]; then
 /opt/codegames/bin/node "$source_dir/scripts/admin-init.mjs" /etc/codegames "${ADMIN_ORIGIN:?Set ADMIN_ORIGIN to the HTTPS site origin}"
fi
chown root:codegames /etc/codegames/admin-auth.json
chmod 640 /etc/codegames/admin-auth.json
install -m 644 "$source_dir/deploy/systemd/codegames-admin.service" /etc/systemd/system/codegames-admin.service
install -m 644 "$source_dir/deploy/systemd/codegames-event.service" /etc/systemd/system/codegames-event.service
systemctl daemon-reload
systemctl enable --now codegames-admin.service
systemctl restart codegames-admin.service
systemctl disable --now codegames.timer
systemctl enable --now codegames-event.service
systemctl restart codegames-event.service
printf 'Installed release %s. Configure the Nginx template before starting a manual run.\n' "$release"
