# Vible

Online teaching platform built with Nuxt 4, Nitro, and PostgreSQL.

[Repository](https://github.com/nelan138/vible-online-teaching-platform) · [Release `v1.0.1`](https://github.com/nelan138/vible-online-teaching-platform/releases/tag/v1.0.1) · 23 December 2026

**Release notes** — Improved course navigation, clearer notifications and grade badges, and reuse of existing local Docker containers.

## Install

Use Git, Node.js 26.14.0 with npm, pnpm 12.28.0, Bash, and OpenSSL.

```sh
git clone --branch v1.0.1 https://github.com/nelan138/vible-online-teaching-platform.git
cd vible-online-teaching-platform/src/web
pnpm install --frozen-lockfile
```

Run the remaining commands from `src/web/`.

## Run locally

Start Docker and run `npm run local`. The [launcher](src/web/scripts/local.sh) configures the database and session secret, applies migrations, and starts Nuxt. Local mode needs no `.env` file or cloud credentials.

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Press **Ctrl+C** to stop.

## Configure, build, and run the Node server

For the [Node build](render.yaml), export these variables in your shell.

| Variable | Value |
| --- | --- |
| `NUXT_DATABASE_URL` | Unpooled Neon PostgreSQL connection string |
| `NUXT_JWT_SECRET` | Generate once with `openssl rand -base64 32` and reuse across restarts |
| `NUXT_PUBLIC_APP_ORIGIN` | Exact browser origin, e.g. `http://127.0.0.1:3000` |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Endpoint and region of the private Neon bucket `vible-files` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Bucket credentials |

```sh
pnpm build:render
DATABASE_URL="$NUXT_DATABASE_URL" pnpm db:migrate
HOST=127.0.0.1 PORT=3000 node .output/server/index.mjs
```

Check [`/api/health`](http://127.0.0.1:3000/api/health) for `{"ok":true}`. See the [deployment guide](docs/dev/deployment.md) for hosted setup.

## User guide

1. Register separate **Teacher** and **Student** accounts.
2. As the teacher, select **Courses → + → Add course** and share the invite code.
3. As the student, select **Courses → + → Join course** and enter the code.
4. As the teacher, approve the request under **Participants** and publish work under **Content → + → Add assignment**.
5. As the student, select **Submit file**. The teacher can grade it under **See submissions → Grade**.
