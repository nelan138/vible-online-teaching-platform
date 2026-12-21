# Backend API

Nuxt serves the [routes](../../src/web/server/api) under `/api`. [Services](../../src/web/server/services) enforce business rules and use the [database client](../../src/web/server/db/client.ts). The UI and server share [response types](../../src/web/shared/types), [input schemas](../../src/web/shared/schemas.ts) and [auth constants](../../src/web/shared/auth.ts).

## Conventions

- **Auth:** `vible_session` (HS256 access token, 15 min, `Path=/`) and `vible_refresh` (opaque, 7 days, `Path=/api/auth`), both `HttpOnly`, `SameSite=Lax`, `Secure` when `NUXT_PUBLIC_APP_ORIGIN` is https.
- **CSRF:** every non-`GET/HEAD/OPTIONS` request needs `X-Requested-With: XMLHttpRequest`, no `Sec-Fetch-Site` other than `same-origin`, and an `Origin` (or `Referer`) equal to `NUXT_PUBLIC_APP_ORIGIN`. No CORS headers are ever sent.
- **Errors:** `{ statusCode, statusMessage, data: { code } }`. Codes the client uses: `REFRESH_RACE` (retry refresh once), `SESSION_REVOKED` (go to login), `VALIDATION_FAILED` (`data.issues`), `DEADLINE_PASSED`, `ALREADY_SUBMITTED`, `EMAIL_TAKEN`, `ALREADY_REQUESTED`, `NOT_PENDING`, `HAS_REPLIES`, `INVALID_ATTACHMENT`.
- **401 vs 403 vs 404:** 401 = no or revoked session; 403 = signed in but not allowed (wrong role, not the owner, not an approved member); 404 = the id does not exist.
- **Session checks** depend on the route. Reads can trust the access token until expiry. Services use the helpers in [access.ts](../../src/web/server/services/access.ts) to check the token version for protected writes.
- **Uploads** are raw-body `PUT` with `Content-Type`, `Content-Length` and `X-File-Name` (percent-encoded).

## Routes

| Route | Who | Notes |
| :--- | :--- | :--- |
| `POST /api/auth/register` `login` `refresh` `logout`, `GET /api/auth/me` | public / signed in | `refresh` consumes a token before issuing its replacement. Replay under 30 s returns `REFRESH_RACE`. Later reuse revokes all sessions. |
| `GET/POST /api/courses` | teacher | owned courses; create (FR-02A) |
| `GET/PATCH/DELETE /api/courses/:courseId` | owner (GET: owner or approved student) | `inviteCode` only for the owner |
| `POST /api/enrollments`, `GET /api/enrollments` | student | request by invite code; a rejected student may ask again |
| `GET /api/courses/:id/enrollments`, `PATCH/DELETE …/enrollments/:studentId` | owner | approve/reject (pending only), remove |
| `PUT /api/courses/:id/attachments` | owner | upload one file, unattached |
| `GET/POST /api/courses/:id/contents`, `PATCH/DELETE …/contents/:contentId`, `DELETE …/contents/:contentId/attachments/:attachmentId` | read: members, write: owner | create/patch take `attachmentIds` from the upload step |
| `GET/POST /api/courses/:id/assignments`, `GET/PATCH/DELETE …/assignments/:assignmentId`, `DELETE …/attachments/:attachmentId` | read: members, write: owner | `dueDate` is an ISO 8601 string with offset |
| `GET /api/assignments/:id/submissions` | owner | assignment plus all submissions |
| `GET/PUT /api/assignments/:id/submissions/me` | student | `PUT` is a raw-body upload; 409 if one exists (BR-09) |
| `DELETE /api/assignments/:id/submissions/:submissionId` | student, own | blocked after the deadline unless late is allowed (BR-07) |
| `PATCH /api/assignments/:id/submissions/:submissionId` | owner | `{ score, feedback }`, can be revised |
| `GET /api/submissions` | student | own submissions |
| `GET /api/attachments/:id` | members, see below | `Content-Disposition` per RFC 6266/5987, `nosniff`, private no-store |
| `GET/POST /api/courses/:id/posts`, `DELETE …/posts/:postId` | members | announcements teacher only; delete by author or owner, only without replies |
| `GET /api/notifications`, `DELETE /api/notifications/:id` | recipient | created on enrollment decisions, grading and announcements |

Download access: material and assignment files go to the owner and approved students; a submission file goes to its student and the course owner; an unattached file goes to its uploader.

## Decisions worth knowing

- **Upload is two steps for materials, one for submissions.** A material can have several files, so the teacher uploads each (`PUT …/attachments`) and then references the ids. A submission has exactly one file, so `PUT …/submissions/me` stores the file and writes the rows in one request, and answers `201` only after both succeeded (NFR-06). If the rows fail, the object is deleted with `event.waitUntil`.
- **No interactive transactions.** The Neon HTTP driver has none, so only statements grouped in `db.batch` or one SQL statement share a transaction. Refresh consumption and replacement are separate operations.
- **Password hashing is `bcryptjs`, cost 12.** Argon2id WASM cannot compile at runtime on Workers. Its CPU time on a deployed Free-plan Worker has **not** been measured yet (ADR-003 section 6); that needs a deployment.
- **Notifications have no `title` column,** so the title is derived from `type`.
- **Content has no `type` column,** so the API always returns `type: "material"`.
- **Orphaned files** from deleted courses, items and assignments are left to the [nightly Worker](../../src/web/workers/reconciler/index.ts).

## Testing

Follow the [local setup](../../README.md#local-development) first. From `src/web/`, use `pnpm test` for unit tests and `pnpm test:db` for the constraints and cleanup queries against disposable PostgreSQL.

With `pnpm dev` running in a separate terminal, run `pnpm test:e2e`. The [HTTP suite](../../src/web/test/api.e2e.test.ts) defaults to `http://localhost:3000`. It registers real accounts and writes files to the local R2 emulator. One test waits 31 seconds to cross the refresh reuse window.
