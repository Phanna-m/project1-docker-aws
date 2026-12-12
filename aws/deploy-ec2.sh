#!/usr/bin/env bash
set -euo pipefail

# Run this script inside the project1/ folder on your AWS EC2 instance.
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker not found. Installing Docker..."
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf update -y
    sudo dnf install -y docker
    sudo systemctl enable --now docker
    sudo usermod -aG docker "$USER" || true
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update -y
    sudo apt-get install -y docker.io docker-compose-v2
    sudo systemctl enable --now docker
    sudo usermod -aG docker "$USER" || true
  fi
fi

if ! docker compose version >/dev/null 2>&1 && ! sudo docker compose version >/dev/null 2>&1; then
  echo "Installing Docker Compose v2 plugin..."
  sudo mkdir -p /usr/local/lib/docker/cli-plugins
  sudo curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
    -o /usr/local/lib/docker/cli-plugins/docker-compose
  sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example."
fi

DOCKER="docker"
if ! docker info >/dev/null 2>&1; then
  DOCKER="sudo docker"
fi

$DOCKER compose up -d --build
$DOCKER compose ps

PUBLIC_IP=$(curl -s --max-time 2 http://169.254.169.254/latest/meta-data/public-ipv4 || echo "<EC2-PUBLIC-IP>")
echo "Deployment complete!"
echo "Frontend: http://${PUBLIC_IP}:8080"
echo "Backend:  http://${PUBLIC_IP}:3000/api/tasks"
