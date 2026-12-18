# Implementation & Documentation Reconciliation Plan

## Goal

Establish a single, contradiction-free specification across `docs/` and align the repository structure, database schema, server API routes, and Nuxt frontend to match it.

---

## Phase 1 — Reconcile Internal Documentation Conflicts (SKIPPED)

Out of scope for now. Do not edit or rely on:

- `docs/dev-notes/**` (`schema.md`, `api.md`, `components.md`, `stores.md`, `data.md`).
- The design diagrams in `docs/design/` (`system_context_diagram.png`, `container_diagram.png`, `component_diagram.png`, `erd.jpg`, `screen_flow_diagram.png`). They are not updated to match `ADR-003` for now.

Source of truth for Phases 2–4: [`srs.md`](../requirements/srs.md), [`vision.md`](../requirements/vision.md) and the ADRs (`ADR-001` to `ADR-005`). The decisions that Phase 1 would have made are fixed at the top of Phase 3 instead.

---

## Phase 2 — Monorepo & Workspace Alignment (`ADR-005`)

Follow [`ADR-005`](../design/adr/ADR-005-monorepo-pnpm-workspaces.md) as the authoritative workspace layout:

> **Scope change (backend-first):** build the database and backend from scratch, driven by the SRS and ADRs. The existing frontend in `src/` stays untouched until Phase 5, when it is moved into `apps/web`. `schema.md`, `api.md` and the other `dev-notes` contracts are not used as inputs for Phases 2–4.

**Prerequisites:** Node v24 and pnpm 10 (already installed). Work on branch `chore/monorepo-workspace` cut from an up-to-date `main`, per the git workflow rule. Commit once at the end of this phase.

### Step 1 — Clean the stale directories
- `apps/` and `packages/` exist only as untracked caches (`.nuxt`, `node_modules`) with no tracked files. Check with `git ls-files apps packages` (must print nothing), then delete both.
- `src/pnpm-lock.yaml` is untracked and belongs to the old flat frontend. Leave it alone until Phase 5, then replace it with the root lockfile.

### Step 2 — Root workspace files
- `package.json`: `private: true`; `packageManager: "pnpm@10.x"` (pin the exact installed version); `engines.node >=22`; scripts `build`, `lint`, `typecheck`, `test`, each calling `turbo run <task>`; devDependencies `turbo` and `typescript` only.
- `pnpm-workspace.yaml`: `packages: ["apps/*", "packages/*"]`. `src/` is deliberately not listed.
- `turbo.json`: tasks `build` (`dependsOn: ["^build"]`, outputs `dist/**` and `.output/**`), `typecheck` and `lint` (`dependsOn: ["^build"]`), `test`, and `dev` (`cache: false`, `persistent: true`).
- `.gitignore`: add `node_modules`, `.turbo`, `.nuxt`, `.output`, `dist`, `.dev.vars`, `.env*` (except `.env.example`).

### Step 3 — Packages, created in dependency order
Every package is `private`, uses `"type": "module"`, and exposes `build`, `lint` and `typecheck` scripts so that the Turborepo tasks run on all of them.
1. `packages/config` (`@vible/config`): `tsconfig.base.json` (strict, `moduleResolution: "bundler"`, `noUncheckedIndexedAccess`) and a shared ESLint flat config. It has no runtime dependencies.
2. `packages/shared` (`@vible/shared`): an empty `src/index.ts` for now. Phase 3 fills it with the enums and the BR-06 allow-list, and Phase 4 adds the Zod schemas and CSRF constants. Depends on `zod`.
3. `packages/db` (`@vible/db`): `drizzle-orm`, `@neondatabase/serverless`, `drizzle-kit` (dev), and `@vible/shared` as `workspace:*`. The package stays empty here. The schema is Phase 3.
4. `apps/web` (`@vible/web`): a backend-only Nuxt 4 / Nitro skeleton. It sets `nitro.preset: "cloudflare-pages"` ([`ADR-001`](../design/adr/ADR-001-nuxt-fullstack-edge-runtime.md)), has no pages or UI, and depends on `@vible/shared` and `@vible/db` as `workspace:*`. Include one health route (`server/api/health.get.ts`) so the build has something to compile.
   - Build output goes to `apps/web/dist` (`_worker.js` plus static assets), as `ADR-005` notes.

### Step 4 — Verify (exit criteria)
- `pnpm install` from the root succeeds, and the root lockfile references all four workspace packages.
- `pnpm turbo run build lint typecheck` passes with no errors. A second run hits the Turborepo cache.
- `pnpm --filter @vible/web build` writes `apps/web/dist/_worker.js`.
- `git status` shows no tracked file under `src/` changed.
- No package imports from `docs/`, and none references `dev-notes` contracts.

### Out of scope
- `packages/ui` (optional in `ADR-005`) is not created.
- CI workflow and Cloudflare Pages project settings are deferred. Note the build command from `ADR-005` for later: `pnpm --filter @vible/web run build`, output directory `apps/web/dist`.

---

## Phase 3 — Database & Object Storage Foundation (`ADR-002`, `ADR-003`, `ADR-004`, `schema.md`)

**Decisions fixed for this phase** (sources: SRS business rules and the ADRs, not `schema.md`):

- **Submissions** (`BR-09`, `FR-05E`): one row per student per assignment, `UNIQUE(assignment_id, student_id)`. Withdrawing hard-deletes the row and its attachment, with a compensating R2 delete. No `is_current` or attempt history, so `ADR-004` §3 is updated to match.
- **Object keys:** the key is stored only in `attachments.storage_key` (unique). `ADR-004`'s `materials.file_key` / `submissions.file_key` references become `attachments.storage_key`.
- **File allow-list (`BR-06`):** `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.zip`, `.png`, `.jpg`, `.jpeg`, as in `ADR-004`. Update the SRS to baseline it.
- **Grading** (`FR-06A`, `BR-08`): `score` (`CHECK >= 0`), `feedback` and `graded_at` are nullable columns on `submissions`. Withdrawing a submission deletes its grade.
- **Late flag** (`FR-05C`): `submissions.is_late` is set once, when the student submits, so a later deadline change does not rewrite it.
- **Email** (`BR-01`): uniqueness is case-insensitive, through a unique index on `lower(email)`.
- **Orphaned files:** deleting a course, content item or assignment leaves its `attachments` rows. The reconciliation Worker deletes attachments that no join table or submission references and that are older than 24 hours, together with their R2 objects.
- **Auth:** Google OAuth is deferred; email + password only (`ADR-003`).
- **Rules the database cannot enforce** (teacher-only course owner, approved-student-only submit, same-course reply parent, deadline and `allowLate` checks) are enforced in the service layer in Phase 4.

1. **Drizzle Schema (`packages/db`)**
   - Define the tables from the SRS and `ADR-002`/`ADR-003`/`ADR-004`: `users` (`password_hash`, `role` enum `student | teacher`, `token_version` default 1), `refresh_tokens` (`token_hash` unique, `expires_at`, `revoked_at`), `courses`, `enrollments`, `contents`, `attachments`, `content_attachments`, `assignments`, `assignment_attachments`, `submissions`, `discussion_posts` (with an announcement flag for `FR-07A`), `notifications`.
   - Use UUID primary keys, `pgEnum` for role and enrollment status (`pending | approved | rejected`), and composite primary keys for `enrollments` and the two attachment join tables.
   - Enforce foreign keys with `ON DELETE CASCADE` for course, assignment and content deletion, `UNIQUE(email)`, `UNIQUE(invite_code)`, `UNIQUE(storage_key)`, and a `CHECK` that `size_bytes` is between 1 and 20,971,520. Add indexes on foreign keys and on `refresh_tokens.token_hash`.
   - Export a `createDb(databaseUrl)` factory using `drizzle-orm/neon-http`.
   - Generate migrations with `drizzle-kit generate`, review the SQL, and apply them to a Neon dev branch with `drizzle-kit migrate`.
   - Write a seed script with sample teachers, students, courses, enrollments in each status, materials, assignments, submissions and posts. Seed passwords use a throwaway hash until `password.ts` exists in Phase 4.
   - Test the constraints against the Neon dev branch or a local Postgres: duplicate email, duplicate invite code, duplicate submission, cascade deletes, and the size check.
2. **Cloudflare R2 Storage & Reconciliation (`ADR-004`)**
   - Configure the `R2_BUCKET` binding in `wrangler.jsonc` for production and local development (`nitro-cloudflare-dev` with Miniflare, so no Cloudflare account is needed locally).
   - Put the allow-list, 20 MiB limit and magic-byte signature table in `@vible/shared`.
   - Implement the streaming validator (`apps/web/server/utils/upload.ts`): pre-read header checks (`411`, `400`, `413`, `415`), stream-head magic-byte sniffing, extension + MIME cross-validation, `FixedLengthStream(contentLength)` piping into `R2_BUCKET.put(...)`, and `event.waitUntil(r2.delete(...))` compensating deletes on DB errors. Unit-test the NFR-08 cases: allowed file, empty file, exactly 20 MiB, 20 MiB + 1 byte, disallowed type, and extension/content mismatch.
   - Add the separate scheduled reconciliation Worker (`0 3 * * *`) in its own workspace package. It deletes R2 objects older than 24 hours with no matching `attachments.storage_key`, deletes unreferenced `attachments` rows older than 24 hours (and their objects), and reports (without deleting) rows whose object is missing. It works in bounded batches.
3. **Exit criteria**
   - Migrations apply to an empty database and the seed runs.
   - Constraint tests pass.
   - Upload validator tests pass.
   - A manual check shows an invalid file is rejected before anything is written to the local R2 bucket, and that a forced DB failure triggers the compensating delete.

---

## Phase 4 — Backend API & Security Middleware (`ADR-003`, `api.md`, `NFR-02`)

1. **Middleware & Auth Utilities (`apps/web/server/`)**
   - `server/utils/encoding.ts` & `server/utils/jwt.ts`: Web Crypto `HS256` sign/verify (`JWT_SECRET` + `JWT_SECRET_PREVIOUS` rotation window, ±30 s clock skew, `iss: 'vible'`).
   - `server/utils/password.ts`: Edge-compatible Argon2id WASM or `bcryptjs` (cost ≥ 12) per `ADR-001` / `ADR-003` (measure CPU time on deployed Free-plan Worker).
   - `server/middleware/csrf.ts`: enforce `X-Requested-With: XMLHttpRequest`, `Sec-Fetch-Site === 'same-origin'`, and `Origin` / `Referer` matching `APP_ORIGIN` on all unsafe HTTP methods; never emit CORS headers on `/api/*`.
   - `server/middleware/auth.ts`: verify `vible_session` cookie and attach `event.context.user = { id, role, v }`.
2. **Auth Routes (`/api/auth/*`)**
   - `POST /api/auth/register`
   - `POST /api/auth/login`
   - `POST /api/auth/refresh` (atomic rotation, `< 30s` `REFRESH_RACE`, `>= 30s` reuse detection revoking all refresh tokens + incrementing `users.token_version`)
   - `POST /api/auth/logout`
   - `GET /api/auth/me`
3. **Domain API Routes (`docs/dev-notes/database/api.md`)**
   - **Courses** (`/api/courses/*`): teacher-only creation/update/delete; ownership + `token_version` verification on mutations.
   - **Enrollments** (`/api/enrollments/*`, `/api/courses/:courseId/enrollments/*`): student invite-code request (`pending`), teacher approve/reject/remove.
   - **Materials & Assignments** (`/api/courses/:courseId/contents/*`, `/api/courses/:courseId/assignments/*`): teacher mutations; owner + approved-student reads.
   - **Submissions & Grading** (`/api/assignments/:assignmentId/submissions/*`): deadline and `allowLate` enforcement, withdrawal (`DELETE`), teacher list and grading (`PATCH`).
   - **Attachments** (`/api/attachments/:attachmentId`): authenticated download with course-membership check and RFC 6266 / RFC 5987 `Content-Disposition` + `X-Content-Type-Options: nosniff`.
   - **Discussions & Notifications** (`Should` / `Could` per `srs.md`): course forum posts/replies (same-course parent check, delete only when reply-free) and user notifications.

---

## Phase 5 — Frontend Integration & Verification (`components.md`, `stores.md`, `NFRs`)

1. **Client Auth & `$fetch` Interceptor**
   - Replace `src/app/middleware/authenticate-user.ts` debug fixture with `auth.global.ts` calling `POST /api/auth/refresh` once before redirecting to `/login?redirect=<relative-path>` (`ADR-003`).
   - Add global `$fetch` plugin injecting `X-Requested-With: XMLHttpRequest`, coalescing `401` refreshes to one in-flight promise per tab, and retrying once on `REFRESH_RACE`.
   - Update `VLoginForm`, `VRegisterForm`, and `/account/*` pages per reconciled [`components.md`](app/components.md).
2. **Wire Pinia Stores to APIs**
   - Replace `data/temp/*.ts` imports in all 10 stores ([`stores.md`](app/stores.md)) with `$fetch` API calls and raw-body `PUT` upload helpers (`ADR-004`).
3. **Verification against `srs.md` & `ADR-001` / `ADR-003` / `ADR-004`**
   - Automated unit/integration tests (Vitest / `@nuxt/test-utils`) covering `BR-01`–`BR-09`, `NFR-02` authorization matrix, `NFR-06` upload/DB rollback, and `NFR-08` file boundaries (0 B, 20 MiB, 20 MiB + 1 B, disallowed MIME, extension/magic-byte mismatch).
   - Measure Cloudflare Workers Free-plan CPU time for password hashing, SSR, and 20 MiB streaming uploads.
   - Verify keyboard accessibility (`NFR-04`) and `360px` / `1366px` layouts (`NFR-05`).
