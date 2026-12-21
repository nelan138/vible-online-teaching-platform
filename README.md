# Vible

Vible is an online teaching platform built with Nuxt 4. The UI, API, database tools and scheduled cleanup Worker share one package and one lockfile in [src/web/](src/web/).

## Local development

Use Node 26, pnpm 12.28.0 and Docker Compose. The [package manifest](src/web/package.json) lists all supported Node versions. Start with a disposable local database.

```sh
cd src/web
pnpm install --frozen-lockfile
cp .env.example .env
openssl rand -base64 32
```

Set `NUXT_JWT_SECRET` in `src/web/.env` to the generated value. Drizzle uses `DATABASE_URL` over TCP. Nuxt uses `NUXT_DATABASE_URL` through the local Neon HTTP proxy. Run the remaining commands from `src/web/`.

```sh
docker compose up -d --wait
pnpm db:migrate
pnpm dev
```

Open [localhost:3000](http://localhost:3000) and register a teacher or student. If you change the browser origin, change `NUXT_PUBLIC_APP_ORIGIN` to match. Local development emulates R2.

## Project layout

The repository keeps source code in [src/](src/), documentation in [docs/](docs/) and assignment submissions in [pa/](pa/). Test plans, cases and reports belong in [docs/test/](docs/test/). The paths below are relative to `src/web/`.

| Path | Responsibility |
| --- | --- |
| `app/` | Pages, components, Pinia stores and composables |
| `server/api/`, `server/services/` | Nitro routes, access checks and business rules |
| `server/db/` | Drizzle schema and Neon client |
| `shared/` | Response types, Zod schemas, auth constants and upload rules |
| `drizzle/`, `scripts/seed.ts` | Migration history and optional sample data |
| `workers/reconciler/` | Scheduled Cloudflare Worker that cleans up orphaned files |
| `test/` | Executable unit, database and HTTP tests |

Nuxt imports shared code through `#shared`. Keep database drivers and credentials out of `shared/`. Drizzle and the scheduled Worker use relative imports so they can run independently of Nuxt. The [pnpm settings](src/web/pnpm-workspace.yaml) only configure dependency build permissions.

## Checks

Run these commands from `src/web/`.

| Command | What it checks |
| --- | --- |
| `pnpm lint` | ESLint for Vue and TypeScript |
| `pnpm typecheck` | Nuxt app, server, shared types, scripts, tests and Worker |
| `pnpm test` | Unit tests without external services |
| `pnpm test:db` | Creates, migrates and truncates the disposable `vible_test` database using the local stack |
| `pnpm test:e2e` | Sends real requests to the running app at `http://localhost:3000` or `E2E_BASE_URL`. Use a disposable app, database and bucket. |
| `pnpm build` | Produces the Cloudflare Pages bundle in `dist/` |
| `pnpm preview` | Serves the built Pages bundle at `http://localhost:3000` with Wrangler. Stop the dev server first. |

After changing the schema, run `pnpm db:generate`, review the SQL in `drizzle/` and apply it with `pnpm db:migrate`. **`pnpm db:seed` wipes the configured database tables.** See [development data](docs/dev-notes/app/data.md) before using it.

## Cloudflare

Set the Cloudflare Pages root directory to `src/web`, the build command to `pnpm build` and the output directory to `dist`. Configure the `NUXT_*` values from [.env.example](src/web/.env.example) and the `R2_BUCKET` binding in [wrangler.jsonc](src/web/wrangler.jsonc).

The [cleanup Worker](src/web/workers/reconciler/wrangler.jsonc) runs daily at 03:00 UTC. Configure its own `DATABASE_URL` secret for Neon HTTP and the same R2 bucket as the web app. To run the Worker locally, set `DATABASE_URL` in `src/web/workers/reconciler/.dev.vars` to the value of the web app’s `NUXT_DATABASE_URL` so both use the proxy.

From `src/web/`, verify the bundle with `pnpm exec wrangler deploy --dry-run --config workers/reconciler/wrangler.jsonc`. The separate `pnpm deploy:reconciler` command publishes the Worker.
