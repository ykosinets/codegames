#!/usr/bin/env bash
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo'; exit 1; }
domain=${DOMAIN:-codegames.ykosinets.duckdns.org}
web_root=${WEB_ROOT:-/var/www/codegames}
[[ $domain =~ ^[a-z0-9.-]+$ ]] || exit 64
[[ $web_root =~ ^/[a-zA-Z0-9/_-]+$ ]] || exit 64
source_dir=$(cd "$(dirname "$0")/.." && pwd)
install -d -m 755 /var/backups/codegames /etc/codegames "$web_root"
if [[ -f /etc/nginx/sites-available/codegames ]]; then cp /etc/nginx/sites-available/codegames "/var/backups/codegames/nginx-$(date -u +%Y%m%dT%H%M%SZ).conf"; fi
if [[ ! -f /etc/letsencrypt/live/$domain/fullchain.pem ]]; then
 cat > /etc/nginx/sites-available/codegames <<HTTP
server {
 listen 80;
 listen [::]:80;
 server_name $domain;
 root $web_root;
 location / { try_files \$uri =404; }
}
HTTP
 ln -sfn /etc/nginx/sites-available/codegames /etc/nginx/sites-enabled/codegames
 nginx -t
 systemctl reload nginx
 certbot certonly --webroot -w "$web_root" -d "$domain" --agree-tos --register-unsafely-without-email --non-interactive
fi
sed -e "s|__DOMAIN__|$domain|g" -e "s|__WEB_ROOT__|$web_root|g" "$source_dir/deploy/nginx.conf.template" > /etc/nginx/sites-available/codegames
ln -sfn /etc/nginx/sites-available/codegames /etc/nginx/sites-enabled/codegames
printf '%s\n' "$domain" > /etc/codegames/domain
install -m 755 "$source_dir/deploy/certbot-deploy-hook" /etc/letsencrypt/renewal-hooks/deploy/codegames-nginx-reload
nginx -t
systemctl reload nginx
systemctl enable --now certbot.timer
