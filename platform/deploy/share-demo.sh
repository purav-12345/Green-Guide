#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
port=${GREEN_GUIDE_HTTP_PORT:-3000}
export GREEN_GUIDE_HTTP_BIND=127.0.0.1
export GREEN_GUIDE_SECURE_COOKIE=1

if ! command -v tailscale >/dev/null; then
  printf '%s\n' "Install Tailscale from https://tailscale.com/download and sign in first." >&2
  exit 1
fi

case "${1:-start}" in
  start)
    docker compose -f "$root/platform/compose.yaml" --project-name green-guide-share up -d --build
    for ((attempt=0; attempt<60; attempt++)); do
      if curl --silent --fail --max-time 3 "http://127.0.0.1:$port/api/v1/health" >/dev/null; then
        exec tailscale funnel --bg "http://127.0.0.1:$port"
      fi
      sleep 2
    done
    printf '%s\n' "The Compose demo is still starting. Inspect the green-guide-share service logs." >&2
    exit 1
    ;;
  stop)
    tailscale funnel --bg "http://127.0.0.1:$port" off
    docker compose -f "$root/platform/compose.yaml" --project-name green-guide-share stop
    ;;
  *) printf 'Usage: %s [start|stop]\n' "$0" >&2; exit 2 ;;
esac
