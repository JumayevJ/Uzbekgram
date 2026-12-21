#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?Configure the private DATABASE_URL in Render}"
if [ "${EMAIL_OTP_ONLY:-}" = 1 ]; then
  : "${BREVO_API_KEY:?Configure the Brevo API key}"
  : "${BREVO_FROM_EMAIL:?Configure a verified sender email}"
  : "${EMAIL_OTP_SECRET:?Configure a random email OTP secret}"
  if [ "${#EMAIL_OTP_SECRET}" -lt 32 ]; then echo "Email OTP secret must have at least 32 characters" >&2; exit 1; fi
else
  : "${BETA_INVITE_CODE:?Configure the invitation code for the legacy deployment}"
  if [ "${#BETA_INVITE_CODE}" -lt 32 ]; then echo "Beta invitation code must have at least 32 characters" >&2; exit 1; fi
fi
export WEB_ORIGIN="${WEB_ORIGIN:-${RENDER_EXTERNAL_URL:-}}"
if [[ ! "$WEB_ORIGIN" =~ ^https://[^/]+$ ]]; then
  echo "Configure WEB_ORIGIN as an HTTPS origin without a trailing slash" >&2; exit 1
fi
# The public proxy is the only listener exposed to external traffic.
export API_HOST=127.0.0.1
export PORT="${PORT:-10000}"
DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}" npm run db:deploy
pids=()
cleanup(){ if [ "${#pids[@]}" -gt 0 ]; then kill "${pids[@]}" 2>/dev/null || true; wait "${pids[@]}" 2>/dev/null || true; fi; }
trap cleanup EXIT
trap 'exit 143' TERM INT
PORT=4000 node apps/api/dist/main.js & pids+=("$!")
node node_modules/next/dist/bin/next start apps/web -p 3000 -H 127.0.0.1 & pids+=("$!")
caddy run --config /app/deploy/Caddyfile --adapter caddyfile & pids+=("$!")
# Crash the container when any critical process exits; platform restarts it.
wait -n "${pids[@]}"
exit 1
