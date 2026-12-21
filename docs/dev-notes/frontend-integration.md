# Frontend integration & verification (Phase 5)

The Nuxt UI lives in [app](../../src/web/app) next to the [API](../../src/web/server/api). Both use [shared response types](../../src/web/shared/types). The Pinia stores fetch data from the running API.

## Client auth (`ADR-003`)

- **Rendering:** `/user/**` and `/courses/**` are client-rendered (`routeRules`), so the browser's cookie jar carries the session and a refresh can set cookies. Account pages stay SSR.
- **`middleware/auth.global.ts`:** if no user is cached, it calls `GET /api/auth/me`. On failure it calls `POST /api/auth/refresh` once, and only then goes to `/account/login?redirect=<path>`. `utils/redirect.ts` accepts only same-origin relative paths. The user is exposed as `route.meta.user`, as before. Public pages probe the session once per page load.
- **`plugins/api.ts` → `$api` / `useApi()`:** every request carries `X-Requested-With: XMLHttpRequest`. A `401` starts one shared refresh per tab (`utils/apiClient.ts`), then the request is retried once. `REFRESH_RACE` retries the refresh once. `/api/auth/*` and `SESSION_REVOKED` are never retried. Errors become `ApiError` with the server's message, status and `code`.
- **Forms:** `VLoginForm` and `VRegisterForm` show the server error and a loading state. Register has a role picker, because the API requires `role`. Google sign-in stays a "not available yet" toast (`ADR-003`: email + password only). Sign out is in the header.

## Stores

All ten stores call the API. Signatures follow [`stores.md`](app/stores.md) except where noted:

| Store | Change |
| :--- | :--- |
| `teacherCourses.add` | takes `{ name, description }`; the server sets the teacher and the invite code |
| `courseContents.add/update`, `courseAssignments.add/update` | take `File[]`; each file is a raw-body `PUT …/attachments` (`ADR-004`), then the item references the ids |
| `studentSubmission.add` | takes `{ assignmentId, attachment: File }`; one `PUT` stores the file and the rows |
| `assignmentSubmissions.load/grade` | context is `{ courseId, assignmentId }`; the user comes from the session |
| `courseDiscussion.add` | no `userId`; the server uses the session |
| `userNotifications.load` | no argument |

`Submission` gained `isLate` (set once at submit time, `FR-05C`). The submissions page uses it for the Late column.

UI additions: **Join course** dialog (student), **Submit file** and **Withdraw submission** on the course page. The teacher-side "Add content", "Add assignment" and "Attach file(s)" buttons were inert placeholders before and still are; the stores behind them are ready.

## Verification

Run [the checks](../../README.md#checks) from `src/web/`. Unit tests cover client refresh logic and redirect handling. The HTTP suite covers sessions, access control, file validation and course workflows. The duplicate submission test can fail before writing a file, so it does not prove compensation after a database failure.

### Earlier manual checks

The following observations were recorded during Phase 5.

| Check | Result |
| --- | --- |
| Browser, real backend | register → dashboard; create course; student joins by code → pending → approved; student submits, withdraws; an invalid file is rejected with a toast and nothing is left in the database; silent refresh (`GET 401` → `POST /api/auth/refresh 200` → retried `GET 200`) |
| `NFR-04` keyboard | Sign-in works with the keyboard only; tab order is header → form → links; menus and dialogs take focus and close on Escape. Fixed: the bell, account menu and floating "+" buttons had no accessible name |
| `NFR-05` layout | No horizontal overflow at `360px` or `1366px` on dashboard, courses, course, roster, forum and submissions. Fixed: the full-bleed hero (`100vw`) scrolled the dashboard sideways by the scrollbar width |

## Not measured: Workers Free-plan CPU time

This needs a deployed Worker, so it is **not done**. What can be said locally:

- **Password hashing is the problem.** `bcryptjs` at cost 12 takes about **430 ms of CPU per hash or verify** in Node (10 runs, 406–468 ms). The Workers Free plan allows 10 ms of CPU per request. A login or registration will very likely be cut off there. `ADR-003` §6 already flagged this. Options: the Workers Paid plan (30 s CPU limit), or a native-speed KDF through Web Crypto at a cost that meets `NFR-07`. Decide after a deployed measurement.
- **Bundle:** `src/web/dist/_worker.js` is about 1 MiB gzipped (Free-plan limit: 3 MiB).
- **SSR:** the signed-in app is client-rendered, so server CPU for those pages is the API only. Only the account pages and `/` are server-rendered.
- **20 MiB upload:** production uses `FixedLengthStream` where available. Local emulation can buffer uploads. Worker CPU cost remains unmeasured. The local test passes in the e2e suite.

## Known gaps

- The Phase 1 documents (`stores.md`, `components.md`, `api.md`) were not reconciled. Where they differ from the table above, the code is right.
- The teacher-side content and assignment composers and "Attach file(s)" have no UI yet.
