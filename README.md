# Vible

Vible is an online teaching platform. Teachers publish materials and assignments, approve enrollment requests, and grade work. Students join courses, submit files, and read feedback.

[GitHub repository](https://github.com/nelan138/vible-online-teaching-platform) · [Releases](https://github.com/nelan138/vible-online-teaching-platform/releases) · [Install and run](#install-and-run-locally) · [User guide](#user-guide) · [PA3 architecture](#pa3-architecture-and-repository-layout)

## PA5 release notes

**Proposed release tag** `v1.0.0` · **Status** Unreleased

- **Accounts and courses** — Register with email and password as a teacher or student. Teachers can create, rename, and delete courses and approve requests made through an invite code or link.
- **Coursework** — Publish files and assignments with deadlines and a late policy. Students can submit, withdraw, and replace work while submissions are open. The assignment card shows late status, grades, and feedback.
- **Communication** — Use the course forum for posts and announcements. Check **Notifications** for in-app updates.
- **Deployment** — The web app and API run together on Render. Neon provides PostgreSQL, private file storage, and scheduled cleanup.

## Install and run locally

Use Git, Bash, Node.js 26.14.0 with npm, pnpm 12.28.0, OpenSSL, and a running Docker daemon. The [package manifest](src/web/package.json) lists other supported Node versions.

```sh
git clone https://github.com/nelan138/vible-online-teaching-platform.git
cd vible-online-teaching-platform/src/web
pnpm install --frozen-lockfile
npm run local
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Use this exact origin for sign-in. A fresh database starts empty, so register accounts using the [user guide](#user-guide).

The [local launcher](src/web/scripts/local.sh) sets the database URLs, generates a session secret, starts or reuses PostgreSQL 16 and the Neon HTTP proxy, applies migrations, and starts Nuxt. Wrangler emulates file storage locally. The default setup needs no `.env` file or cloud credentials.

- Keep ports `3000` (Nuxt), `55437` (PostgreSQL), and `4444` (proxy) available. The proxy hostname `db.localtest.me` must resolve to `127.0.0.1`.
- Press **Ctrl+C** to stop Nuxt and the containers the launcher started. The Docker volume `vible-local-dev-pg16` keeps your database between runs.
- For a disposable database, stop the local stack first and run `npm run local -- --temporary`. This changes PostgreSQL storage only.

### Manual configuration with Docker Compose

Use this option if you want to manage the local services and session secret yourself. Stop the launcher first because both setups use port `4444`. Compose uses its own database volume and exposes PostgreSQL on port `5432`.

From `src/web/`, copy [`.env.example`](src/web/.env.example) to `.env` and set `NUXT_JWT_SECRET` to the output of `openssl rand -base64 32`. Keep the example database URLs and browser origin for the default [Compose configuration](src/web/docker-compose.yml).

```sh
docker compose up -d --wait
pnpm db:migrate
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Stop Nuxt with **Ctrl+C**, then run `docker compose down`.

## User guide

To try both roles, use a normal browser window for the teacher and a private window for the student. Register each account with a different email address. The **+** button in the lower-right corner opens the actions menu.

1. **Teacher** — Open **Courses → + → Add course**, enter a name, and select **Create**. Open the course and share its **Invite code** or use **Copy invite link**.
2. **Student** — Open **Courses → + → Join course**, enter the code, and select **Request to join**. The course stays pending until the teacher approves it.
3. **Teacher** — In **Participants**, open the menu beside the student's name and select **Approve**. Return to **Content → + → Add assignment**, enter a name, set a future deadline, and select **Publish**. Use **+ → Add content** to share course materials.
4. **Student** — Reopen **Courses**, enter the approved course, and choose **Submit file** on the assignment. Pick a nonempty [supported file](src/web/shared/upload.ts) up to 20 MiB, such as a PDF. To replace it, choose **Withdraw submission**, confirm, and submit again.
5. **Teacher** — Choose **See submissions → Grade**, enter a score and optional feedback, and select **Save grade**. The student can reopen the assignment to see the result.

## Build and run the Node server

The [Render deployment](render.yaml) uses `pnpm build:render` for Node. The default `pnpm build` targets Cloudflare Pages. To run the Node build yourself, install dependencies as above and export these settings in the shell that will run the server.

| Environment variable | Value |
| --- | --- |
| `NUXT_DATABASE_URL` | Unpooled Neon PostgreSQL connection string for the target database |
| `NUXT_JWT_SECRET` | Generate once with `openssl rand -base64 32` and keep it stable across restarts |
| `NUXT_PUBLIC_APP_ORIGIN` | Exact browser origin, such as `http://127.0.0.1:3000` for the command below |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | S3 endpoint and region for the private Neon bucket named `vible-files` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Credentials for that bucket |

Run these commands from `src/web/`. The migration command updates the database selected by `NUXT_DATABASE_URL`. Check the target before running it.

```sh
pnpm build:render
DATABASE_URL="$NUXT_DATABASE_URL" pnpm db:migrate
HOST=127.0.0.1 PORT=3000 node .output/server/index.mjs
```

Open [`/api/health`](http://127.0.0.1:3000/api/health) and expect `{"ok":true}`. Then sign in and upload and download a file to verify the database and storage. See the [deployment guide](docs/dev/deployment.md) for Render configuration and the daily Neon cleanup function.

## PA3 architecture and repository layout

[PA3 §§3.1–3.5](pa/PA3/T06-PA3.pdf#page=11) describe the web client, API, database, and storage. The implementation combines the proposed `apps/web`, `packages/db`, and `packages/shared` into one Nuxt 4 package under [`src/web/`](src/web/). Paths in the table are relative to that directory.

| PA3 responsibility | Implementation | What lives there |
| --- | --- | --- |
| Presentation | [`app/`](src/web/app/) | Vue pages, Nuxt UI components, route middleware, composables, and Pinia stores |
| API controllers and security guards | [`server/api/`](src/web/server/api/), [`server/middleware/`](src/web/server/middleware/), [`server/utils/`](src/web/server/utils/) | Nitro routes, session and role checks, request validation, and upload checks |
| Application services | [`server/services/`](src/web/server/services/) | Account, course, enrollment, material, assignment, submission, discussion, and notification rules |
| Data access and relational database | [`server/db/`](src/web/server/db/), [`drizzle/`](src/web/drizzle/) | PostgreSQL client, Drizzle schemas, and migrations. Services issue queries directly and check ownership and enrollment. |
| Object storage and cleanup | [`server/storage/`](src/web/server/storage/), [`workers/reconciler/`](src/web/workers/reconciler/) | Private file operations and scheduled removal of unreferenced objects |
| Shared contracts | [`shared/`](src/web/shared/) | TypeScript types, Zod schemas, authentication constants, and file rules |

Since PA3, the team has moved hosting and file storage from Cloudflare Pages and R2 to Render and Neon. Local development still uses the Wrangler R2 emulator. Vible handles email and password sign-in and session cookies itself. Google sign-in and email alerts are unavailable.

At the repository root, [`docs/dev/`](docs/dev/) contains development references, [`docs/test/`](docs/test/) holds test plans and reports, and [`pa/`](pa/) contains assignment deliverables. [Web CI](.github/workflows/ci.yml) builds and tests the Node deployment.

## Verification

From `src/web/`, run `pnpm lint`, `pnpm typecheck`, and `pnpm test`. The [test guide](docs/dev/testing.md) explains how to run the [database, API, and browser suites](src/web/test/) with isolated services.

**Skip `pnpm db:seed` during installation.** It truncates the configured tables and inserts placeholder data. See the [seed guide](docs/dev/database/seed.md) before using it.
