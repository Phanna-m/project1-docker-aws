#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: bash aws/setup-https.sh <domain> <email>"
  echo "Example: bash aws/setup-https.sh phanna-app.duckdns.org you@example.com"
  exit 1
fi

DOMAIN="$1"
EMAIL="$2"

DOCKER="docker"
if ! docker info >/dev/null 2>&1; then
  DOCKER="sudo docker"
fi

mkdir -p certbot/conf certbot/www nginx-https

# 1. Temporary HTTP-only Nginx config for Let's Encrypt ACME challenge
cat > nginx-https/default.conf <<EOF
server {
    listen 80;
    server_name ${DOMAIN};

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        proxy_pass http://frontend:80;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

# 2. Compose override adding Nginx reverse proxy (:80/:443)
cat > docker-compose.https.yml <<'EOF'
services:
  https-proxy:
    image: nginx:alpine
    container_name: project1-https
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx-https/default.conf:/etc/nginx/conf.d/default.conf:ro
      - ./certbot/conf:/etc/letsencrypt:ro
      - ./certbot/www:/var/www/certbot:ro
    depends_on:
      - frontend
EOF

echo "Starting HTTP reverse proxy for ACME verification..."
$DOCKER compose -f docker-compose.yml -f docker-compose.https.yml up -d

echo "Requesting Let's Encrypt certificate for ${DOMAIN}..."
$DOCKER run --rm \
  -v "$(pwd)/certbot/conf:/etc/letsencrypt" \
  -v "$(pwd)/certbot/www:/var/www/certbot" \
  certbot/certbot certonly --webroot \
  -w /var/www/certbot \
  -d "${DOMAIN}" \
  --email "${EMAIL}" \
  --agree-tos \
  --no-eff-email \
  --non-interactive

# 3. Switch Nginx config to HTTPS (:443) + HTTP->HTTPS redirect (:80)
cat > nginx-https/default.conf <<EOF
server {
    listen 80;
    server_name ${DOMAIN};

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://\$host\$request_uri;
    }
}

server {
    listen 443 ssl;
    server_name ${DOMAIN};

    ssl_certificate /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        proxy_pass http://frontend:80;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

echo "Reloading HTTPS reverse proxy..."
$DOCKER compose -f docker-compose.yml -f docker-compose.https.yml restart https-proxy
$DOCKER compose -f docker-compose.yml -f docker-compose.https.yml ps

echo "HTTPS is live at: https://${DOMAIN}"
