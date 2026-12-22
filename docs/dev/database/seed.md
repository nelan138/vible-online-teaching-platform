# Test data seeding plan

Start functional tests with **20 rows and two real files**. Restore that state for each independent case, then apply only the changes listed for that case. Run performance, usability and demo sessions on separate copies so their writes cannot change test preconditions.

The [reference files](seed/) document the starting records. The app and seed scripts do not read them. Each dataset has one CSV per populated table, with [SQL column names](schema.md). The `files/` folders contain sample ZIPs named by `attachments.file_name`. The [account list](accounts.md) identifies each test role. Public references omit passwords, mark password hashes as `[redacted]` and replace active invitation codes with unique INV labels. The original seed workspace keeps the full references in the Git-ignored `local/` directory.

The initial Neon seed combines all four datasets (1,025 rows and six private files). It has 25 courses and 506 enrollments in total. Use the performance dataset alone for PA4 NFR-01 measurements.

The current [seed script](../../../src/web/scripts/seed.ts) truncates tables, uses a placeholder password hash and inserts file metadata without uploading the files. Do not run it against a shared database.

## Initial counts

Each column is a complete starting state **before login**. Teachers and students share the `users` table. File objects live outside PostgreSQL.

| Records | [Functional](seed/functional/) | [Performance](seed/performance/) | [Usability](seed/usability/) | [Demo](seed/demo/) (optional) |
| --- | ---: | ---: | ---: | ---: |
| Teachers | 2 | 2 | 1 | 2 |
| Students | 4 | 50 | 5 | 4 |
| Courses | 2 | 20 | 1 | 2 |
| Enrollments | 3 | 500 | 0 | 3 |
| Materials (`contents`) | 1 | 200 | 1 | 1 |
| Assignments | 4 | 200 | 1 | 4 |
| Submissions | 1 | 0 | 0 | 2 |
| Attachments | 2 | 0 | 1 | 3 |
| Material links (`content_attachments`) | 1 | 0 | 1 | 1 |
| **Database rows** | **20** | **972** | **11** | **22** |
| Stored file objects | 2 | 0 | 1 | 3 |

Start `assignment_attachments`, `refresh_tokens`, `discussion_posts` and `notifications` empty. Login and enrollment decisions create their own tokens and notifications. Leave grades, feedback and grading times null. PA4 covers F01–F05. Keep optional feature tests separate.

## Functional baseline

Use the aliases below in test reports. Give each account a unique address such as `s1@vible.test`. Reserve `student01@example.test` and `teacher01@example.test` for the registration and login cases.

| Course | Teacher | Invitation code | Starting state |
| --- | --- | --- | --- |
| C1 · Software Engineering | T1 | `INV-03` | S1 approved, S2 pending, S3 rejected, S4 has no row |
| C2 · Databases | T2 | `INV-04` | No enrollments, materials or assignments |

Set `decided_at` to null for pending requests and to a time at or after `requested_at` for decisions. Removal deletes the enrollment. Keep S4 distinct from a student who had access and lost it.

T1 publishes **Week 1 material** in C1 with `lesson.zip`. S1 owns the only submission, `a.zip`. Link the first file through `content_attachments` and the second directly through `submissions.attachment_id`.

Let D be 12:00 UTC on the day after seeding. Record D for replay. Date the accounts, C1, S1's approval and the assignments before the earliest deadline. Set `is_late` from whether `submitted_at` exceeds the deadline at submission time.

| C1 assignment | `due_at` | `allow_late` | S1's work |
| --- | --- | --- | --- |
| A1 | D + 7 days | false | `a.zip`, on time |
| A2 | D + 7 days | true | None |
| A3 | D − 7 days | false | None |
| A4 | D − 7 days | true | None |

## Starting state by test case

Use a fresh copy per independent variant. The row count includes the baseline and setup for **one trial** before login. Keep the same records throughout a single workflow. No case depends on another case running first.

To meet PA5's minimum of two automated use cases with two scenarios each, start with registration (TC-01, valid and duplicate) and login (TC-02, correct and wrong password). Run all PA4 variants for acceptance.

| PA4 case | Rows | Prepare before the test | Check during the test |
| --- | ---: | --- | --- |
| TC-01 | 20 | Both reserved addresses unused. Start signed out. | Register both roles. Duplicate and malformed emails create no further users. |
| TC-02 | 20 | Give S1 the reserved student email in this copy only. | Correct and wrong passwords in separate sessions. Only the first opens My Courses. |
| TC-03 | 20 | Record the C1 material URL and original bytes. | T1 can read and publish. S1 can only read. T2, S2 and signed-out requests can do neither. |
| TC-04 | 20 | Leave Biology and Biology II unused. | T1 creates and renames one course. Empty names change nothing. |
| TC-05 | 21 | Add Biology owned by T1. | T2 cannot rename or delete it. Cancellation preserves it and confirmation removes it. |
| TC-06 | 20 | Use S1 for the C2 code, S2 for its link and S3 for an unknown code. None has a C2 row. | Code and link each create one pending request. A retry and the invalid code add none. |
| TC-07 | 21 | Add S4 pending in C1 alongside S2. Keep the protected material. | Approve S2, reject S4. Only S2 gains access. A repeat join leaves one S2 row. |
| TC-08 | 20 | Verify S1 can download `lesson.zip` and save the URL. | Remove S1 from C1 and retry that URL in the same session. Access must end. |
| TC-09 | 21 | Approve S4 in empty C2. Keep `lesson.zip` absent from C2. | T2 publishes it, S4 compares bytes, then T2 deletes it. S4's old URL stops working. |
| TC-10 | 20 | T1 and the size fixtures below. | Only the two valid near-limit archives become materials. |
| TC-11 | 20 | T1 publishes in C1. S1 starts each type trial with A2 empty, before its deadline. | Test each extension on both routes. Reopen accepted files and check rejected attempts leave no records. |
| TC-12 | 20 | Keep the original C1 material and a distinct second archive. | S1 and T2 cannot delete the original or publish another. Compare the original bytes. |
| TC-13 | 20 | Leave Worksheet 1 absent. | T1 creates it due at D, then changes late submission from off to on. Reopen as T1 and check S1's list. |
| TC-14 | 23 | Add one approved student and one empty assignment per trial. | At D−1 s and D, both settings accept on time. |
| TC-15 | 22 | Add two identical assignments except for opposite late settings. S1 has no work on either. | At D+1 s only the enabled assignment accepts work and marks it late. |
| TC-16 | 23 | Add an assignment, S1's submission and a separate attachment for `a.zip`. | Six duplicate attempts with `b.zip` preserve `a.zip`. In four fresh trials at D−1 s and D, withdrawal and replacement leave only `b.zip`. |
| TC-17 | 24 | Use the TC-16 setup plus an approved C1 enrollment for S4. | S4 cannot withdraw S1's work in any of six variants. At D+1 s S1 can withdraw and replace only with late enabled. The replacement is late. |
| TC-18 | 22 | Add one approved student per size trial. Use A2 before its deadline. | Only the two valid near-limit ZIPs produce readable submissions. |
| TC-19 | 22 | Keep S1/A1 as the accepted control. Give each failure trial a fresh approved student without work on A1. | Check both stores after every failure as described below. |
| TC-20 | 22 | Add B1 in C2 and S1 pending in C2. Keep S1 approved in C1. | S1 sees A1. Direct requests for the C2 list and B1 details disclose neither. S1 stays pending in C2. |

- For TC-14, TC-18 and TC-19, add a different student and one approved C1 enrollment per trial. These two rows are included in the counts above.
- For TC-14 through TC-17, set the new C1 assignments due at D. Seed existing work before D−1 s. Fix the server clock at the specified times, including the check when the upload finishes. The six variants pair D−1 s, D and D+1 s with late submission off and on.

## Files and failure trials

Measure and checksum each fixture locally. Only store files linked in the starting state. During a test, upload a material file first and publish the material with its attachment ID. For a submission, send the file directly to the student's submission endpoint. Never pre-insert a rejected file. For TC-09, check that the student loses access immediately. Physical cleanup of detached material files can happen later.

| Purpose | Inputs | Expected result |
| --- | --- | --- |
| Download and replacement | Small, valid `lesson.zip`, `a.zip` and `b.zip` with different contents | A download matches the expected archive byte for byte. |
| TC-10 and TC-18 | Empty file and valid ZIPs of 20,971,519, 20,971,520 and 20,971,521 bytes | The first two ZIPs pass. Empty and oversized uploads fail. Unit-test all four sizes plus 1 byte. One byte passes the size check alone. |
| TC-11 | One valid sample each of `.zip`, `.jpg`, `.jpeg`, `.png`, `.pdf`, `.docx`, `.pptx`, `.xlsx` and UTF-8 `.txt` | All nine pass on each route under PA4 §6. |
| Negative type checks | An inert `.exe` sample, a mismatched extension and MIME type, and a PDF name and MIME type with PNG bytes | Reject on both routes without publishing or accepting a submission. |

**TC-19 / NFR-06** uses ten valid uploads before the deadline. Interrupt four transfers, fail three object writes and force three definite database rejections after a successful object write. Restore the dependency between attempts. For each trial, record the error and attempted key, wait for cleanup and verify no success message, partial row or new object remains. Download S1's control again and compare bytes. Check before resetting so cleanup defects remain visible.

## Performance (NFR-01)

Use a dedicated deployed test database. Create 20 courses numbered 1–20. Give odd courses to one teacher and even courses to the other. Each course gets 10 distinct materials and 10 assignments without attachments.

Number `load01` through `load50` from `i = 0` to `49`. For each student, approve courses `1 + ((2 * i + k) % 20)` for `k = 0…9`. For example, load01 joins courses 1–10 and load02 joins 3–12. This gives **10 courses per student, 25 students per course and 500 unique pairs**.

Sign in all 50 students before warm-up. Rotate evenly through these [list APIs](../server/api.md), using only the student's approved course IDs.

| Student list | GET route | Expected rows per response |
| --- | --- | ---: |
| My Courses | `/api/enrollments` | 10 approved |
| Materials | `/api/courses/:courseId/contents` | 10 |
| Assignments | `/api/courses/:courseId/assignments` | 10 |

`GET /api/courses` is teacher-only. Warm up for one minute, then schedule one request per student every five seconds for ten minutes. Stagger the starting route by student. The target is **6,000 measured requests, 2,000 per route**, excluding login, warm-up and file transfers. Record the build, environment, network latency, actual request counts, P95 and error rate per route. Each route needs P95 ≤ 2 seconds and < 1% unexpected server errors.

## Other runs

| Run | Data and checks |
| --- | --- |
| NFR-02 · Access | Compare each protected operation with an allowed control. Include T1, T2, S1–S4, removed S1 and signed-out requests. In a separate copy, approve S4 and verify S4 cannot read S1's submission. For assignment downloads add a T1 brief, its attachment row and one `assignment_attachments` link. Denials must disclose no protected data and change no records or files. |
| NFR-03 · Usability | Give five first-time participants separate new accounts, one invitation and a valid ZIP each. Provide one teacher, one course, one linked material and one open assignment. Start with no requests. Time joining, finding the material and submitting. Exclude login and the approval wait. Record time and assistance per participant. At least four must finish independently within five active minutes. |
| NFR-04 · Keyboard | Use a fresh registration address, C1 invitation, teacher approval, the material and A2. Complete registration, login, enrollment, material access and submission by keyboard. Check focus, labels and field errors. |
| NFR-05 · Browsers | Recreate each acceptance scenario with separate role accounts and sessions per run. Record OS and stable Chrome, Edge, Firefox and Safari versions. Run all scenarios at 360 and 1366 CSS pixels. All eight combinations must pass. |
| NFR-07 · Credentials | On the deployed test build, use a disposable account with access to a known file. Check HTTPS for sign-in, protected data and downloads. Inspect stored credentials, logs and responses for plaintext password exposure. |
| PA5 demo | Clone the functional baseline. Add S1's on-time submission and file for A3, saved before its past deadline. Show blocked withdrawal on A3 and late submission on A4. Use S4 for joining and S2 for rejection. Reset after each rehearsal. |

## Reproducibility and verification

1. Use a disposable local database and test bucket for integration tests, a fresh pair per CI run and isolated staging for deployed evidence. Verify both targets before resetting anything. The [database test helpers](../../../src/web/test/db/helpers.ts) guard the database name. The [HTTP tests](../../../src/web/test/api.e2e.test.ts) create their own users, so keep those runs separate.
2. Generate stable UUIDs and unique codes per dataset. Use synthetic `.test` emails and [hashPassword](../../../src/web/server/utils/password.ts) with test-only credentials. Never seed sessions or include passwords or cookies in reports.
3. Write the real bytes under keys from [courseFileKey and submissionFileKey](../../../src/web/server/services/attachments.ts). Match the uploader, name, MIME type and byte count. Insert related rows in one transaction. Remove newly written objects on rollback. Restore both stores between variants, including files removed during a test.
4. Before login, compare counts with the selected column plus case changes. Check unique enrollment and submission pairs and verify every file link, key and checksum. Smoke-test sign-in and downloads on a disposable copy in separate role sessions. Save the build, dataset, case, variant, IDs, UTC clock and file checksums with the run.
5. Record actual outcomes in `test-cases.xlsx` and link defects in `test-report.xlsx`. Count each case once using its latest verified result. PA4 requires all 20 cases executed, at least 18 passed and no open Critical or High defects. A case passes only if all its variants pass. Blocked or unrun variants prevent completion.

## References and build differences

- [PA3](../../../pa/PA3/T06-PA3.pdf) covers ownership, submission integrity and file storage. [PA4](../../../pa/PA4/T06-PA4.pdf) §§2.3–2.6 and 3–6 define the test data, variants and pass criteria. Use the [implemented schema](schema.md) for table names and keys.
- In Google Drive under `Fit@US/Nhập môn CNPM/PA`, see PA2 §5, PA5's testing and walkthrough sections, the project rubric and the two reporting templates.
- `PA5_Seed_Data_Requirements_Khang.md` supplies the 20-row and 972-row starting points. The case-specific counts, separate usability and demo layouts, sample identifiers and balanced load distribution are proposed here.
- At `92d41b2`, the join form takes a code only, [upload rules](../../../src/web/shared/upload.ts) omit `.txt` and the UI lacks the late-setting edit. The roster is teacher-only. The local `origin/main` snapshot at `84b7471` adds invite links, text uploads, the late toggle, a student participant list and Neon object storage support. Check the actual build and storage target. Keep PA4 expectations unchanged for TC-06, TC-11 and TC-13.
