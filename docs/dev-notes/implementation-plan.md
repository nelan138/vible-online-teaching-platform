# Implementation & Documentation Reconciliation Plan

## Goal

Establish a single, contradiction-free specification across `docs/` and align the repository structure, database schema, server API routes, and Nuxt frontend to match it.

---

## Phase 1 — Reconcile Internal Documentation Conflicts (Docs as Source of Truth)

Before writing implementation code, resolve contradictions inside `docs/` so every developer reads one consistent contract.

### 1.1 Define Document Precedence

Establish an explicit authority hierarchy across `docs/`:

1. **Requirements & Business Rules**: [`docs/requirements/srs.md`](../requirements/srs.md) and [`docs/requirements/vision.md`](../requirements/vision.md) govern *what* the system must do.
2. **Architecture Decisions**: [`ADR-001`](../design/adr/ADR-001-nuxt-fullstack-edge-runtime.md) through [`ADR-005`](../design/adr/ADR-005-monorepo-pnpm-workspaces.md) govern *how* runtime, database, authentication, object storage, and repository layout work (superseding earlier draft diagrams where they differ).
3. **Implementation Contracts**: [`schema.md`](database/schema.md), [`api.md`](database/api.md), [`components.md`](app/components.md), and [`stores.md`](app/stores.md) govern exact tables, endpoints, DTOs, and UI contracts.

### 1.2 Resolve Specific Doc-to-Doc Mismatches

1. **Auth & OAuth (`ADR-003` vs diagrams & `components.md`)**
   - Mark earlier references to Neon Auth / Google OAuth in [`system_context_diagram.png`](../design/system_context_diagram.png), [`container_diagram.png`](../design/container_diagram.png), [`component_diagram.png`](../design/component_diagram.png), and [`erd.jpg`](../design/erd.jpg) as superseded by [`ADR-003`](../design/adr/ADR-003-jwt-httponly-cookie-auth.md) (`HS256` JWT in `SameSite=Lax` `HttpOnly` cookies + rotating opaque refresh tokens in PostgreSQL).
   - Decide whether Google OAuth (`googleSignIn` / `googleSignUp` emits in [`components.md`](app/components.md) and `/account/select-role` in [`screen_flow_diagram.png`](../design/screen_flow_diagram.png)) is deferred/removed or kept as an optional provider issuing `ADR-003` cookies. *(Recommended default: defer/remove Google OAuth to match `ADR-003` and `FR-01A`/`FR-01B`.)*
   - Update `VRegisterForm` in [`components.md`](app/components.md) to collect `name` and `role` (`"student" | "teacher"`), matching [`api.md`](database/api.md) (`POST /api/auth/register`) and `BR-01`.
2. **Role Casing & User Field Names (`ADR-003` vs `schema.md` & `api.md`)**
   - Standardize on [`schema.md`](database/schema.md) / [`api.md`](database/api.md) / `src/shared/types/user.ts`: `role: "student" | "teacher"` and `name` (instead of `'TEACHER' | 'STUDENT'` and `fullName`). Update [`ADR-003`](../design/adr/ADR-003-jwt-httponly-cookie-auth.md) snippets to match.
3. **Submission Uniqueness & Resubmission (`srs.md` / `schema.md` vs `ADR-004`)**
   - Align [`schema.md`](database/schema.md), [`api.md`](database/api.md), and [`ADR-004`](../design/adr/ADR-004-direct-r2-object-storage.md) on one model.
   - *Recommended default*: Keep `BR-09` / `FR-05E` UX (student explicitly withdraws an existing submission via `DELETE` before submitting again), backed in PostgreSQL by `is_current` + partial unique index `UNIQUE(assignment_id, student_id) WHERE is_current` (or hard-delete on withdraw with compensating R2 cleanup if prior attempt audit history is not required). Document the chosen behavior in both `schema.md` and `ADR-004`.
4. **Upload Contract & Attachment Normalization (`ADR-004` vs `api.md` & `schema.md`)**
   - Keep [`schema.md`](database/schema.md)'s normalized `Attachment` table (`id`, `storageKey`, `name`, `uploadedAt`, `mimeType`, `sizeBytes`) and `ContentAttachment` / `AssignmentAttachment` / `Submission.attachmentId` foreign keys so [`api.md`](database/api.md) DTOs remain intact.
   - Update [`api.md`](database/api.md) so file-bearing endpoints use [`ADR-004`](../design/adr/ADR-004-direct-r2-object-storage.md)'s raw-body `PUT` streaming upload (`Content-Type`, `Content-Length`, RFC 3986 percent-encoded `X-File-Name`), and add authenticated download routes (`GET /api/attachments/:attachmentId`) streaming from R2.
   - Document the multi-file attach flow for `Content` and `Assignment` in `api.md` (e.g., `POST` metadata record + raw-body `PUT` attachment upload routes, or upload attachment first and pass attachment IDs).
5. **File Allow-List (`srs.md` `BR-06` vs `ADR-004`)**
   - Baseline `BR-06` in [`srs.md`](../requirements/srs.md) using [`ADR-004`](../design/adr/ADR-004-direct-r2-object-storage.md)'s allow-list (`.pdf`, `.docx`, `.pptx`, `.xlsx`, `.zip`, `.png`, `.jpg`, `.jpeg`, their MIME types, and magic-byte signatures), or explicitly add `.txt` / legacy `.doc` / `.ppt` if required.

---

## Phase 2 — Monorepo & Workspace Alignment (`ADR-005`)

Follow [`ADR-005`](../design/adr/ADR-005-monorepo-pnpm-workspaces.md) as the authoritative workspace layout:

1. Remove stale untracked `apps/` and `packages/` cache directories (`.nuxt` / `node_modules`) and initialize a clean pnpm + Turborepo workspace:
   - Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`.
   - `apps/web` (`@vible/web`): migrate the Nuxt 4 application from `src/` here, configured with Nitro's `cloudflare-pages` preset ([`ADR-001`](../design/adr/ADR-001-nuxt-fullstack-edge-runtime.md)).
   - `packages/shared` (`@vible/shared`): migrate `src/shared/types/*` here; add Zod validation schemas, `CSRF_HEADER_NAME` / `CSRF_HEADER_VALUE` ([`ADR-003`](../design/adr/ADR-003-jwt-httponly-cookie-auth.md)), and `BR-06` file size/type allow-list constants ([`ADR-004`](../design/adr/ADR-004-direct-r2-object-storage.md)).
   - `packages/db` (`@vible/db`): Drizzle ORM schema (`@neondatabase/serverless` + `drizzle-orm/neon-http`), `drizzle.config.ts`, generated SQL migrations, and seed scripts ([`ADR-002`](../design/adr/ADR-002-postgresql-drizzle-orm.md)).
   - `packages/config` (`@vible/config`): shared ESLint and TypeScript base configurations.
2. Verify `pnpm install` and Turborepo tasks (`build`, `lint`, `typecheck`).

---

## Phase 3 — Database & Object Storage Foundation (`ADR-002`, `ADR-003`, `ADR-004`, `schema.md`)

1. **Drizzle Schema (`packages/db`)**
   - Implement tables from [`schema.md`](database/schema.md) and [`ADR-003`](../design/adr/ADR-003-jwt-httponly-cookie-auth.md): `users` (`passwordHash`, `role` enum `student | teacher`, `tokenVersion`), `refresh_tokens`, `courses`, `enrollments`, `contents`, `attachments`, `content_attachments`, `assignments`, `assignment_attachments`, `submissions`, `discussion_posts`, `notifications`.
   - Enforce primary keys, foreign keys (`ON DELETE CASCADE` where required for course/assignment/content deletion), `UNIQUE(email)`, `UNIQUE(invite_code)`, and submission uniqueness.
   - Generate and run migrations via `drizzle-kit generate` / `drizzle-kit migrate`, plus seed scripts matching [`data.md`](app/data.md).
2. **Cloudflare R2 Storage & Reconciliation (`ADR-004`)**
   - Configure Cloudflare Pages R2 binding (`R2_BUCKET`) for production and local development.
   - Implement server streaming validator (`server/utils/upload.ts`): pre-read header checks (`411`, `400`, `413`, `415`), stream-head magic-byte sniffing, extension + MIME cross-validation, `FixedLengthStream(contentLength)` piping into `R2_BUCKET.put(...)`, and `event.waitUntil(r2.delete(...))` compensating deletes on DB errors.
   - Add the separate scheduled reconciliation Worker (`0 3 * * *`) to clean orphaned R2 objects (> 24 hours old) and report rows missing their R2 object.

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
