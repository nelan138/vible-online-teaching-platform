#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# npm may be running under an older system Node even when nvm has a supported version.
if ! node -e 'const [major, minor, patch] = process.versions.node.split(".").map(Number)
  process.exit(major >= 26 || (major === 24 && minor >= 15) ||
    (major === 22 && (minor > 22 || (minor === 22 && patch >= 3))) ? 0 : 1)'; then
  nvm_script="${NVM_DIR:-$HOME/.nvm}/nvm.sh"
  if [[ ! -s "$nvm_script" ]]; then
    echo "Use a Node.js version supported by package.json, for example Node 26." >&2
    exit 1
  fi
  source "$nvm_script" --no-use
  node_bin="$(nvm which 26)"
  export PATH="$(dirname "$node_bin"):$PATH"
fi

export NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55437/vible
export NUXT_DATABASE_URL=postgres://postgres:postgres@db.localtest.me:5432/vible
export NUXT_PUBLIC_APP_ORIGIN=http://127.0.0.1:3000
NUXT_JWT_SECRET="$(openssl rand -base64 32)"
export NUXT_JWT_SECRET
pg=""
proxy=""
cleanup() {
  if [[ -n "$proxy" ]]; then docker stop "$proxy" >/dev/null || true; fi
  if [[ -n "$pg" ]]; then docker stop "$pg" >/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
storage=(-v vible-local-dev-pg16:/var/lib/postgresql/data)
if [[ "${1:-}" == "--temporary" ]]; then storage=(--tmpfs /var/lib/postgresql/data); fi
pg=$(docker run -d --rm --name vible-local-postgres "${storage[@]}" \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=vible \
  -p 127.0.0.1:55437:5432 -p 127.0.0.1:4444:4444 postgres:16)
for attempt in {1..30}; do
  if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d vible >/dev/null; then break; fi
  sleep 1
done
docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d vible
proxy=$(docker run -d --rm --name vible-local-neon --network "container:$pg" \
  -e PG_CONNECTION_STRING=postgres://postgres:postgres@127.0.0.1:5432/vible \
  ghcr.io/timowilhelm/local-neon-http-proxy:main)
node_modules/.bin/drizzle-kit migrate
node_modules/.bin/nuxt dev --host 127.0.0.1 --port 3000
