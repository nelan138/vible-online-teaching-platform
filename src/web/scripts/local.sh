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

# A previous dev session may have left either container running.
# Stop only what this invocation started, in reverse order.
started=()
cleanup() {
  local id
  for id in "${started[@]}"; do docker stop "$id" >/dev/null || true; done
}
trap cleanup EXIT
trap 'exit 130' INT TERM

start_if_stopped() {
  if [[ $(docker container inspect -f '{{.State.Running}}' "$1") != true ]]; then
    docker start "$1" >/dev/null
    started=("$1" "${started[@]}")
  fi
}

volume=vible-local-dev-pg16
if pg=$(docker container inspect -f '{{.Id}}' vible-local-postgres 2>/dev/null); then
  if [[ ${1:-} == --temporary ]]; then
    echo "A local database already exists. Stop the local stack before starting a temporary database." >&2
    exit 1
  fi
  config=$(docker container inspect -f '{{.Config.Image}} {{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$pg")
  if [[ $config != "postgres:16 $volume" ]]; then
    echo "vible-local-postgres does not use the expected Postgres image and data volume. Check it before continuing." >&2
    exit 1
  fi
  start_if_stopped "$pg"
  if [[ $(docker port "$pg" 5432/tcp) != 127.0.0.1:55437 || $(docker port "$pg" 4444/tcp) != 127.0.0.1:4444 ]]; then
    echo "vible-local-postgres must expose Postgres on localhost:55437 and the Neon proxy on localhost:4444." >&2
    exit 1
  fi
else
  storage=(-v "$volume:/var/lib/postgresql/data")
  if [[ "${1:-}" == "--temporary" ]]; then storage=(--tmpfs /var/lib/postgresql/data); fi
  pg=$(docker run -d --rm --name vible-local-postgres "${storage[@]}" \
    -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=vible \
    -p 127.0.0.1:55437:5432 -p 127.0.0.1:4444:4444 postgres:16)
  started=("$pg")
fi
for attempt in {1..30}; do
  if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d vible >/dev/null; then break; fi
  sleep 1
done
docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d vible

proxy_image=ghcr.io/timowilhelm/local-neon-http-proxy:main
if proxy=$(docker container inspect -f '{{.Id}}' vible-local-neon 2>/dev/null); then
  config=$(docker container inspect -f '{{.Config.Image}} {{.HostConfig.NetworkMode}}' "$proxy")
  if [[ $config != "$proxy_image container:$pg" ]]; then
    echo "vible-local-neon is not the expected proxy for vible-local-postgres. Check it before continuing." >&2
    exit 1
  fi
  start_if_stopped "$proxy"
else
  proxy=$(docker run -d --rm --name vible-local-neon --network "container:$pg" \
    -e PG_CONNECTION_STRING=postgres://postgres:postgres@127.0.0.1:5432/vible \
    "$proxy_image")
  started=("$proxy" "${started[@]}")
fi
node_modules/.bin/drizzle-kit migrate
node_modules/.bin/nuxt dev --host 127.0.0.1 --port 3000
