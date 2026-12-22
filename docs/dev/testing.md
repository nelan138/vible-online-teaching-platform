# PA4 tests

Use [PA4 §§2–6](../../pa/PA4/T06-PA4.pdf) for expected outcomes. Run commands from `src/web` against an isolated build. Keep each actor in a separate session. Use a new database and test bucket for each run that needs an exact starting count. The automated fixtures create their own accounts and records. Nothing reads the reference CSVs.

## Pull request checks

[Web CI](../../.github/workflows/ci.yml) runs on every pull request and merge queue entry. It checks lint and types, builds the Node server for Render, then runs the unit, database, API and Chromium suites.

Each run gets fresh PostgreSQL, a local Neon HTTP proxy and a disposable S3Mock bucket. The database suite creates and resets `vible_test`. The API and browser suites use the built server with a separate migrated `vible` database. Their fixtures seed accounts, records and files without deployment credentials or the placeholder data from `db:seed`.

Download **web-ci-results** from the workflow run for unit coverage, Vitest JUnit XML and the Playwright HTML report. Reports produced before a failure remain available for 14 days. Deployed smoke checks, performance measurements and manual acceptance run separately.

To gate merges, select **Web CI** as a required status check for `main` after its first successful GitHub run. The workflow itself leaves branch protection and Render settings unchanged.

## Automated cases

| PA4 cases | What the tests check | Files |
| --- | --- | --- |
| TC-01–02 | Register each role, reject malformed and duplicate emails, sign in with correct and wrong passwords | [Browser accounts](../../src/web/test/browser/accounts.spec.ts), [sessions](../../src/web/test/api.e2e.test.ts) |
| TC-03–05 | Read and publish by role, create and rename, cancel and confirm deletion | [Browser courses](../../src/web/test/browser/courses.spec.ts) |
| TC-06–08 | Code and link invitations, repeat and invalid requests, decisions and removal | [Browser enrollment](../../src/web/test/browser/enrollment.spec.ts) |
| TC-09, TC-13, TC-20 | Publish and download a ZIP, delete and retry, save the deadline and late policy, deny a pending member access to another course | [Browser coursework](../../src/web/test/browser/coursework.spec.ts), [policy edits](../../src/web/test/access.e2e.test.ts) |
| TC-10–12, TC-18 | Five size checks, exact ZIP boundaries, nine approved extensions, invalid uploads and forbidden edits | [Validator](../../src/web/test/upload.test.ts), [HTTP uploads](../../src/web/test/uploads.e2e.test.ts) |
| TC-14–17 | D−1 s, D and D+1 s with both late settings, duplicate attempts, withdrawal and replacement | [Database and handlers](../../src/web/test/db/submissions.test.ts), [unit decisions](../../src/web/test/serviceWrites.test.ts), [browser replacement](../../src/web/test/browser/coursework.spec.ts) |
| TC-19, NFR-06 | Four short transfers, three failed object writes and three transaction rollbacks after storage | [Recovery](../../src/web/test/db/submissions.test.ts), [error messages](../../src/web/test/browser/coursework.spec.ts) |
| NFR-02 | Owner, other teacher, author, enrolled peer, pending, rejected, removed, never enrolled and signed out | [Access matrix](../../src/web/test/access.e2e.test.ts) |

### Running the suites

- `pnpm test` runs the unit suite. `pnpm test:coverage` adds V8 reports under `coverage/`. Review statement and branch results against both outcomes of each permission, upload and deadline decision. Inspect any uncovered branch before reporting decision coverage.
- `pnpm test:db` creates or migrates **vible_test** and truncates its tables between trials. Set `TEST_ADMIN_URL` for database creation, `TEST_DIRECT_DATABASE_URL` for PostgreSQL and `TEST_DATABASE_URL` for the Neon HTTP driver. Both test connections must reach the same disposable database. The local defaults use PostgreSQL on port 5432 and the HTTP proxy on port 4444. Keep this run separate from the running app.
- `pnpm test:e2e` and `pnpm test:browser` need a running app with a migrated test database and private file storage. Set `E2E_BASE_URL` to its origin, matching the app's configured origin. The default is `http://localhost:3000`. These suites leave test accounts, records and files in the target. Install Chromium once with `pnpm exec playwright install chromium`. Use `pnpm test:browser --grep TC-06` to select one case.
- TC-19 uses the submission handlers, the disposable database and an in-memory storage adapter. A primary key collision on the second insert tests rollback. Wait for cleanup, compare both tables and stored keys, and reopen the accepted control. The browser checks error messages separately using the three error responses. For deployed evidence, repeat each fault in an isolated environment and match the actual message, attempted key, cleanup and control download to the same trial.
- `pnpm test:performance` runs [NFR-01](../../src/web/test/performance.ts) on a dedicated HTTPS deployment. Supply `PERF_URL`, `PERF_DATABASE_URL` for read-only count checks, `PERF_BUILD` and `PERF_PASSWORD_PREFIX` for the 50 load accounts. Use the [performance dataset](database/seed.md#performance-nfr-01) alone. The mixed Neon dataset fails the count check. Record runtime, host, network latency and build. After a one-minute warm-up, expect 2,000 requests per list over ten minutes. Each list needs P95 ≤ 2 s, fewer than 1% server errors and valid responses. An invalid session, wrong dataset or transport failure requires investigation before accepting a run.

## Manual acceptance cases

Repeat the five workflows on the deployed test build. Use the [functional starting states](database/seed.md#starting-state-by-test-case) and the expected outcomes above. Keep the same session when retrying a protected URL. Restore the preconditions before each independent variant.

| Requirement | Procedure | Pass criterion |
| --- | --- | --- |
| NFR-02 · Stored changes | For each denied operation in the access matrix, compare the course records, enrollment decisions, submission and attachment rows, and private object keys against the allowed control. Check the response for protected values. | No protected values are returned. No rows, files or links change. |
| NFR-03 · Usability | Give five first-time students separate accounts, one invitation and a valid ZIP each. Start after login. Time requesting access, locating the material and submitting. Pause while the teacher approves. Record active time and assistance per student. | At least four complete all three tasks independently within five active minutes each. |
| NFR-04 · Keyboard | Use Tab, Shift+Tab, arrows, Enter, Space and Escape. Register, sign out and back in, request enrollment, wait for approval, download the material and submit a ZIP. Try malformed email and blank fields first. Inspect each field's name, role and associated error in the accessibility tree. | Every step is reachable, focus remains visible, fields have programmatic labels and errors identify the affected controls. |
| NFR-05 · Compatibility | Record OS and stable Chrome, Edge, Firefox and Safari versions. Repeat all five workflows at 360 and 1366 CSS pixels in each browser. Check dialogs, menus, forms, rosters and files. | All eight combinations pass without overlap, clipping or unreadable controls. Wide tables may scroll inside their containers. |
| NFR-07 · Credentials | Use a disposable password. Inspect sign-in, protected list and file requests including redirects. Inspect the account's stored credential, application logs and API responses. Keep credentials, cookies and tokens out of evidence. | HTTPS throughout. The stored credential is a salted hash and no checked surface exposes the plaintext password. |

`PA4_BROWSERS=all pnpm test:browser` exercises both widths with installed Chrome and Edge plus Playwright Firefox and WebKit. Verify the actual stable browsers separately, especially Safari. Count each TC once after every variant passes. Keep blocked and unrun variants visible.
