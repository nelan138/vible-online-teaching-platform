# Vible test plan and test cases

**PA4 · Team 06 · Introduction to Software Engineering**

Verify Vible's five required teacher and student workflows. To complete testing, **execute all 20 cases**, **pass at least 18** and **resolve all Critical and High defects**. Count each case once, using its latest verified outcome.

[Scope](#21-objectives-and-scope) · [Non-functional requirements](#23-test-types) · [Test data](#25-environments-and-test-data) · [Exit criteria](#26-entry-and-exit-criteria) · [Defects](#27-defect-management) · [Decision tables](#32-decision-tables) · [Case index](#41-case-index) · [Traceability](#5-requirements-traceability)

This Markdown edition follows sections 2–6 of the [submitted PA4 plan](../../pa/PA4/T06-PA4.pdf). The [test runner guide](../dev/testing.md) maps cases to the implementation. The [seed plan](../dev/database/seed.md) describes the starting records. Record actual outcomes during PA5.

## 2 Test plan

### 2.1 Objectives and scope

For each workflow, compare what the user sees and what the system stores with the PA2 acceptance criteria.

| Feature | Required behavior |
| --- | --- |
| F01 · Accounts and access | Register a student or teacher with an unused valid email and password. Reject duplicate or invalid details. Establish a session only with valid credentials. Enforce role, ownership and enrollment permissions. |
| F02 · Course management | Create and rename a course with a nonempty name. Reject blank names. Preserve a course on cancellation and delete it on owner confirmation. |
| F03 · Enrollment and roster | Accept requests by invitation code or link. Reject invalid and duplicate requests. Approve or reject pending requests. Revoke course access when the teacher removes a student. |
| F04 · Course materials | Let owners publish and delete materials and enrolled students view or download them. Reject invalid uploads before they become available. |
| F05 · Assignments and submissions | Create assignments with deadlines. Check submission, withdrawal and replacement before, at and after the deadline. Check late flags, duplicate submissions, invalid files and failed saves. |

The core plan excludes grading and feedback (F06), announcements and discussions (F07), notifications (F08) and profile customization (F09). Private messaging, payments, live video conferences, directory synchronization and bulk roster imports are outside the product scope.

### 2.2 Test levels

| Level | Responsible | Method |
| --- | --- | --- |
| Unit | Developers | Use Vitest to check both outcomes of permission, file-size, deadline and replacement rules in isolation. |
| Integration | Developers and tester | Use Vitest and `@nuxt/test-utils` with controlled data to exercise API handlers, database writes and file storage. Check records, bytes and cleanup after failures. |
| System | Tester | Use Playwright on the deployed build with separate teacher and student sessions. Verify the visible result and the affected record or protected resource. |
| Acceptance | Tester and project manager | Walk through all five workflows against PA2. Record outcomes in `test-cases.xlsx` and track defects in GitHub Issues. |

### 2.3 Test types

**Functional testing** covers valid and invalid inputs, permissions and resulting data for F01–F05. Use the [case index](#41-case-index) to select the scenarios.

**Non-functional testing** uses the following seven PA2 requirements. Collect the measurements for each requirement separately from the 20 functional case outcomes.

| Requirement | Procedure | Pass criterion |
| --- | --- | --- |
| NFR-01 · Performance | Prepare 20 courses, 500 enrollments, 200 materials and 200 assignments. Sign in 50 users. Warm up for one minute, then send one request per user every five seconds for ten minutes. Split requests evenly across the course, material and assignment lists. Exclude file transfers. Record the environment, latency and counts per list. | For **each** list, the 95th percentile response time is at most 2 seconds and unexpected server errors are below 1%. The schedule targets 6,000 measured requests, 2,000 per list. |
| NFR-02 · Access control | Try every protected operation and file route signed out, as the owner, another teacher, an enrolled student and students without access, including pending and removed students. Compare each denial with a permitted request. | A denied request reveals no protected data and changes no stored record or file. |
| NFR-03 · Usability | Give five first-time students separate prepared accounts, an invitation and a valid file. Time requesting enrollment, locating the material and submitting the file. Exclude sign-in and pause for approval. Record assistance and active time. | At least four of five finish all three tasks independently within five active minutes each. |
| NFR-04 · Accessibility | Use only the keyboard to register, sign in, enroll, open material and submit work. Trigger validation errors. Inspect the accessibility tree and record any blocked step. | Focus remains visible, controls are accessible, inputs have programmatic labels and validation errors identify the affected fields. |
| NFR-05 · Compatibility | Record the OS and exact stable versions of Chrome, Edge, Firefox and Safari. Run every required acceptance scenario in each browser at 360 and 1366 CSS pixels. | All eight combinations pass. Controls remain readable without clipping or overlap. Wide tables may scroll inside their containers. |
| NFR-06 · Submission integrity | Run the ten failure trials in [TC-19](#tc-19-preserve-submission-integrity-when-storage-or-database-saves-fail). Inspect the message, database rows, file storage and an accepted control submission after each failure. | Zero incomplete submissions are reported as successful. No partial submission remains. Clean up newly stored files after a rejected database save. The control stays readable. |
| NFR-07 · Transport and credentials | On the deployed build, inspect authentication, protected data and file transfers. With a disposable account, inspect the stored credential, application logs and API responses. | All protected transfers use HTTPS. None of the three inspected surfaces exposes the plaintext password. |

**Structural testing** uses statement and decision coverage for permissions, uploads and deadlines. Exercise both paths of each decision. Check that rejected operations preserve the stored state. Record coverage in PA5.

**Confirmation and regression testing** starts by repeating the failing steps on the fixed build with the original role and data. Rerun previously passing cases, starting with affected permissions, state changes and boundaries. Record case IDs, build and outcomes.

### 2.4 Test design techniques

| Feature | Techniques | Variants to cover |
| --- | --- | --- |
| F01 | Equivalence partitioning and decision tables | Unused, duplicate and malformed addresses. Correct and incorrect passwords. Owner, other teacher, enrolled student, pending student and signed-out access. |
| F02 | Equivalence partitioning and use cases | Empty and nonempty names on creation and rename. Owner cancellation and confirmation. Another teacher's rename and delete attempts. |
| F03 | State transitions | No request to pending, then approval or rejection. Approved to removed. Retry while pending and while approved. Verify access after every transition. |
| F04 | Boundary values, equivalence partitioning and decision tables | Isolate size from type. Check five byte counts, each approved extension and an excluded type. Vary the role for publishing, deleting, viewing and downloading. |
| F05 | Boundary values, decision tables and state transitions | Check both late settings at three server times. Exercise duplicate attempts, withdrawal, replacement, upload validation and failed saves. |

Cover every feasible decision-table rule with at least one case. For example, rejecting an enrollment must remove the pending request and keep the protected file inaccessible.

### 2.5 Environments and test data

#### 2.5.1 Environments

| Environment | Intended use | Preparation |
| --- | --- | --- |
| Local development | Unit and integration testing | Use local PostgreSQL in Docker or a dedicated Neon branch. Emulate R2 with MinIO or local Wrangler. |
| Continuous integration | Automated checks for each pull request | Create an ephemeral database and seed it afresh for each run. |
| Deployed staging | System testing and evidence for NFR-01 and NFR-07 | PA4 specifies Cloudflare Pages. Record the actual build and environment. Warm up Neon before measuring and record the warm-up. Only deployed measurements qualify for performance and HTTPS evidence. |

#### 2.5.2 Browsers and devices

Use the eight browser and viewport combinations in NFR-05. Use a Mac, an iOS device or a cloud service with Safari for Safari evidence. Start each browser run with separate role accounts and sessions.

#### 2.5.3 Test data

Use reproducible synthetic data under work item 5.3.4. Keep the starting state of each decision or boundary trial independent. Preserve state between steps of a single workflow.

| Data | Starting state |
| --- | --- |
| Teachers and courses | T1 owns C1. T2 owns C2. |
| Students in C1 | S1 is approved, S2 pending, S3 rejected and S4 has no enrollment row. Keep a never-enrolled student distinct from a removed student. |
| Materials | Prepare a known protected file and its original bytes. For publication tests, start with the target material absent. |
| Assignments | A1 and A2 have future deadlines. A3 and A4 have past deadlines. A1 and A3 disallow late work. A2 and A4 allow it. S1 has a submission for A1 and none for A2 in C1. |
| Time | Record each deadline D in UTC. Fix the server time at D−1 second, D or D+1 second. Use 12:00 UTC on the test date for the controlled deadline cases. |
| Size and type | Prepare the five sizes in [§3.1](#31-equivalence-partitions-and-boundary-values). Use one byte only to test size validation. Prepare small valid samples, an excluded file and a file with mismatched extension and MIME type. [§6](#6-changes-since-pa2) records the approved formats. |
| Performance | Use `load01` through `load50`, one per concurrent user, with the NFR-01 counts in an isolated dataset. |

See the [per-case starting states](../dev/database/seed.md#starting-state-by-test-case) for setup details. The CSV files serve as references only.

### 2.6 Entry and exit criteria

**Before execution**, record the deployed build identifier, confirm the smoke test passes and verify the accounts, permissions, courses and files needed for the selected cases.

**Before completion**, check all three conditions.

- Execute all 20 required case IDs and all required variants.
- Pass at least 90% of the cases, or 18 of 20. Use the latest verified outcome for each ID. A case passes only if all its variants pass.
- Leave no Critical or High defect open.

A blocked or unrun variant prevents completion. Report totals and defect links in PA5.

### 2.7 Defect management

| Severity | Meaning |
| --- | --- |
| Critical | A crash, data loss or security breach with no workaround. |
| High | A main function fails and the workaround is difficult. |
| Medium | A function behaves incorrectly and a workaround exists. |
| Low | A minor or cosmetic issue. |

1. **Record the failure.** In the **Test cases** sheet, enter the observed behavior under **Actual Result**, set **Status** to **Fail** and fill in **Tester** and **Tested Date**. Keep the build, role, test data and reproduction steps with the issue.
2. **Check for duplicates.** Search GitHub Issues and **Bug report** by feature and symptom. Reuse the existing issue and Defect ID when they describe the same problem. For a new defect, open an issue and enter the Defect ID, Defect Title, Defect Description, Function ID, Reported By and Date Reported in **Bug report**. Set **Status** to **Open**. Put the issue link and Case ID in **Comment** and the Defect ID in the failed case's **Remark**.
3. **Triage.** The tester records severity in both places. The project manager assigns an owner and priority. Address blockers and broken required workflows first. Record the reason for any deferral.
4. **Fix.** The developer reproduces the failure, identifies the cause and opens a pull request linking the issue and the build or commit to retest.
5. **Retest.** The tester repeats the original steps with the same role and data. Record the build, observed result and outcome. Return unresolved issues to the developer with new evidence.
6. **Check regressions and close.** Huỳnh Trung Ngạn records the related case IDs and outcomes. For a pending-student access fix, verify that an approved student can still read the file. When the original and related checks pass, close the issue, mark the defect **Closed** and add the retest build, date and outcome to **Comment**. Lê Đoàn Nhật Huy includes the results in the PA5 report and checks the exit criteria.

#### GitHub issue template

```text
Title: [Defect] <feature> - <observed failure>
Assignee:
Priority:
Test case ID:
Severity: <Critical / High / Medium / Low>
Related requirement or use case:
Build or commit:
Environment: <browser, OS, local or deployed>
Preconditions: <role, permissions and test data>
Steps to reproduce:
1.
2.
3.
Expected result:
Actual result:
```

#### GitHub pull request template

```text
Title: [Fix #<issue number>] <summary>
Assignee:
Related defect: #<issue number>
Cause: <why the failure occurred>
Change: <what was corrected>
Developer checks: <tests run and results>
Retest instructions: <build, setup and original test case ID>
Regression cases: <related case IDs or workflows>
```

### 2.8 Schedule, responsibilities and tools

These are the dates and assignments in the submitted plan.

| Phase | Planned dates in 2026 | Deliverables |
| --- | --- | --- |
| PA4 · Test planning | 26 November to 2 December | Test plan, design, case list, 15–20 detailed specifications and a case mapping for every required feature. |
| PA5 · Implementation and testing | 3–16 December | Execute the cases, record results, fix and retest defects, and report coverage and outcomes against §2.6. |

| Team member | PA4 ownership | PA5 responsibilities and PA1 work items |
| --- | --- | --- |
| Huỳnh Trung Ngạn, project manager | §§2.7–2.9 and 5 | Coordinate reviews, resolve static-analysis issues, fix defects and run regression tests. 5.5.1 and 5.5.5. |
| Lê Đoàn Nhật Huy, business analyst and tester | §§2.1, 2.4, 2.6, 4.1 and 4.2 | Seed data, automate system scenarios, run functional and non-functional tests, verify exit criteria and compile results and defects. 5.3.4, 5.5.3–5.5.4, 5.5.7–5.5.8 and 5.8.1–5.8.2. |
| Trần Hoàng Minh Khang, designer and architect | §§2.2–2.3 and 3.1–3.2 | Serve as backup tester under PA1 §4.5. Implement keyboard access, focus, labels and responsive behavior. 5.2.3. |
| Trương Hiển Long, developer | §2.5 | Set up the environment and CI, write and run unit tests, smoke-test deployment and document unit coverage. 5.1.2, 5.1.4, 5.5.2, 5.6.2 and 5.8.3. |

| Planned tool | Use |
| --- | --- |
| [GitHub Issues](https://github.com/nelan138/vible-online-teaching-platform/issues) and Projects | Track defects, owners, priorities and status. |
| [GitHub pull requests](https://github.com/nelan138/vible-online-teaching-platform/pulls) and Actions | Review fixes, run build and test checks and link results to defects. |
| Vitest and `@nuxt/test-utils` | Test components, application rules and APIs. |
| Playwright | Automate browser workflows and capture failure evidence. |
| Discord | Coordinate retests and raise blockers. Record decisions in the corresponding issue. |
| [test-cases.xlsx](https://docs.google.com/spreadsheets/d/1UzBj9HhdrnnnlTHJ7Fck4bM_fc6LyjBL/edit) | List features in **Features**. Keep the same feature and case IDs in **Test cases**. Record the name, steps and expected result in PA4, then actual result, status, tester and tested date in PA5. Use **Remark** for defect IDs. |
| [test-report.xlsx](https://docs.google.com/spreadsheets/d/1GQyeH-PnufwNs0RnQn610ry4SBy3QZnC/edit) | Use **Test summary report** for totals and **Bug report** for defects. Use the feature's Function ID and link issues and cases in **Comment**. Update **Status** after verification. |

### 2.9 Test risks

| Risk | Mitigation |
| --- | --- |
| Clock drift changes a deadline outcome. | Fix the server clock and deadline in UTC. Use fresh records at D−1 s, D and D+1 s. |
| Shared sessions hide permission failures. | Use separate browser contexts, retry a known protected URL and inspect stored data. |
| An invalid format obscures a size boundary. | Measure each file. Use valid ZIPs near 20 MiB, a one-byte validator input and small valid files for type checks. |
| Storage and database writes disagree. | Interrupt transfers and fail each dependency separately. Inspect both stores and compare the previously accepted control after every trial. |

## 3 Test design

### 3.1 Equivalence partitions and boundary values

Run each variant independently. The maximum upload size is **20 MiB = 20,971,520 bytes**. Keep type constant when testing size and use small files when testing type.

| Input | Valid | Invalid or restricted | Representatives and cases |
| --- | --- | --- | --- |
| Registration email | Well-formed and unused | Malformed or already registered | `student01@example.test`, the same address again and `student01` without an @ sign. [TC-01](#tc-01-register-with-a-valid-duplicate-or-malformed-email). |
| Course name | Nonempty | Empty | `Biology`, `Biology II` and the empty string during creation and rename. [TC-04](#tc-04-create-and-rename-an-owned-course-with-a-required-name). |
| File size | 1 through 20,971,520 bytes inclusive | 0 or more than 20,971,520 bytes | 0, 1, 20,971,519, 20,971,520 and 20,971,521 bytes. [TC-10](#tc-10-apply-the-material-size-limits-at-both-boundaries) and [TC-18](#tc-18-reject-invalid-submission-sizes-and-accept-the-upper-limit). |
| File type | ZIP, JPEG, PNG, PDF, Word, PowerPoint, Excel and plain text under BR-06 | An extension outside the approved list | `.zip`, `.jpg`, `.jpeg`, `.png`, `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.txt` and excluded `.exe`. [TC-11](#tc-11-apply-the-same-file-type-policy-to-materials-and-submissions). |
| Submission time | At or before D, or after D when late work is enabled | After D when late work is disabled | D−1 s, D and D+1 s with both settings. [TC-14](#tc-14-accept-submissions-just-before-and-exactly-at-the-deadline) and [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline). |

### 3.2 Decision tables

Each row represents one PA4 rule. Check both the user-visible outcome and the stored record. In these tables, S1–S4 identify submission rules. The student aliases in §2.5 are separate.

#### Material access and publishing (BR-04 and BR-05)

| Rule | Requester | Retrieve | Publish | Case |
| --- | --- | --- | --- | --- |
| P1 | Course owner | Allow | Allow | [TC-03](#tc-03-enforce-course-access-for-each-account-role) |
| P2 | Other teacher | Deny | Deny | [TC-03](#tc-03-enforce-course-access-for-each-account-role) |
| P3 | Enrolled student | Allow | Deny | [TC-03](#tc-03-enforce-course-access-for-each-account-role) |
| P4 | Pending student | Deny | Deny | [TC-03](#tc-03-enforce-course-access-for-each-account-role) |
| P5 | Signed out | Deny | Deny | [TC-03](#tc-03-enforce-course-access-for-each-account-role) |

#### Submit a valid file (BR-06, BR-07 and BR-09)

| Rule | Current work | Server time | Late work | Result | Case |
| --- | --- | --- | --- | --- | --- |
| S1 | None | At or before D | Either | Accept on time | [TC-14](#tc-14-accept-submissions-just-before-and-exactly-at-the-deadline) at D−1 s and D |
| S2 | None | After D | Enabled | Accept and mark late | [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline) at D+1 s |
| S3 | None | After D | Disabled | Deny and create no record | [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline) at D+1 s |
| S4 | Exists | Any | Either | Deny and preserve the original | [TC-16](#tc-16-reject-a-duplicate-submission-until-the-original-is-removed) across all six variants |

#### Remove an existing submission (BR-07 and BR-09)

| Rule | Requester owns work | Server time | Late work | Result | Case |
| --- | --- | --- | --- | --- | --- |
| R1 | No | Any | Either | Deny and retain the file | [TC-17](#tc-17-enforce-ownership-and-late-rules-when-removing-a-submission) across all six variants |
| R2 | Yes | At or before D | Either | Allow removal | [TC-16](#tc-16-reject-a-duplicate-submission-until-the-original-is-removed) at D−1 s and D |
| R3 | Yes | After D | Enabled | Allow removal | [TC-17](#tc-17-enforce-ownership-and-late-rules-when-removing-a-submission) at D+1 s |
| R4 | Yes | After D | Disabled | Deny and retain the file | [TC-17](#tc-17-enforce-ownership-and-late-rules-when-removing-a-submission) at D+1 s |

## 4 Test cases

### 4.1 Case index

The automation column records PA4's planned tool for each case. Select an ID to open its full specification.

| ID | Scenario | Requirements | Use cases | Technique | Priority | Automation |
| --- | --- | --- | --- | --- | --- | --- |
| [TC-01](#tc-01-register-with-a-valid-duplicate-or-malformed-email) | Register with a valid, duplicate, or malformed email | FR-01A | UC-01 | Equivalence partitions | High | Playwright |
| [TC-02](#tc-02-log-in-with-correct-and-incorrect-credentials) | Log in with correct and incorrect credentials | FR-01B | UC-02 | Equivalence partitions | High | Playwright |
| [TC-03](#tc-03-enforce-course-access-for-each-account-role) | Enforce course access for each account role | FR-01C | UC-03, UC-07 | Decision table | High | Playwright |
| [TC-04](#tc-04-create-and-rename-an-owned-course-with-a-required-name) | Create and rename an owned course with a required name | FR-02A, FR-02B | UC-04 | Equivalence partitions | Medium | Playwright |
| [TC-05](#tc-05-delete-a-course-only-with-owner-confirmation) | Delete a course only with owner confirmation | FR-02B, FR-01C | UC-04 | Use-case alternatives | High | Playwright |
| [TC-06](#tc-06-request-enrollment-by-invitation-and-prevent-duplicate-requests) | Request enrollment by invitation and prevent duplicate requests | FR-03C | UC-06, UC-09 | State transitions | High | Playwright |
| [TC-07](#tc-07-approve-or-reject-a-pending-enrollment) | Approve or reject a pending enrollment | FR-03A, FR-03C | UC-10 | State transitions | High | Playwright |
| [TC-08](#tc-08-revoke-course-access-when-an-enrolled-student-is-removed) | Revoke course access when an enrolled student is removed | FR-03B | UC-08, UC-10 | State transitions | High | Playwright |
| [TC-09](#tc-09-publish-download-and-delete-a-course-material) | Publish, download and delete a course material | FR-04A, FR-04B | UC-05, UC-07 | Use-case workflow | High | Playwright |
| [TC-10](#tc-10-apply-the-material-size-limits-at-both-boundaries) | Apply the material size limits at both boundaries | FR-04A | UC-05 | Boundary values | High | Vitest |
| [TC-11](#tc-11-apply-the-same-file-type-policy-to-materials-and-submissions) | Apply the same file-type policy to materials and submissions | FR-04A, FR-05B | UC-05, UC-13 | Equivalence partitions | High | Vitest |
| [TC-12](#tc-12-deny-material-management-to-students-and-other-teachers) | Deny material management to students and other teachers | FR-01C, FR-04A | UC-05 | Decision table | High | Vitest |
| [TC-13](#tc-13-create-a-dated-assignment-and-persist-its-late-setting) | Create a dated assignment and persist its late setting | FR-05A, FR-05D | UC-11, UC-12 | Use-case workflow | Medium | Playwright |
| [TC-14](#tc-14-accept-submissions-just-before-and-exactly-at-the-deadline) | Accept submissions just before and exactly at the deadline | FR-05B, FR-05C | UC-13 | Boundary values + decision table | High | Vitest |
| [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline) | Apply the late setting one second after the deadline | FR-05B, FR-05C, FR-05D | UC-12, UC-13 | Decision table + boundary values | High | Vitest |
| [TC-16](#tc-16-reject-a-duplicate-submission-until-the-original-is-removed) | Reject a duplicate submission until the original is removed | FR-05B, FR-05E | UC-13 | State transitions + decision table | High | Vitest |
| [TC-17](#tc-17-enforce-ownership-and-late-rules-when-removing-a-submission) | Enforce ownership and late rules when removing a submission | FR-05D, FR-05E | UC-13 | Decision table | High | Vitest |
| [TC-18](#tc-18-reject-invalid-submission-sizes-and-accept-the-upper-limit) | Reject invalid submission sizes and accept the upper limit | FR-05B | UC-13 | Boundary values | High | Vitest |
| [TC-19](#tc-19-preserve-submission-integrity-when-storage-or-database-saves-fail) | Preserve submission integrity when storage or database saves fail | FR-05B | UC-13 | Failure recovery | High | Vitest |
| [TC-20](#tc-20-list-only-assignments-the-student-may-access) | List only assignments the student may access | FR-01C | UC-11 | Decision table | Medium | Playwright |

### 4.2 Case specifications

Use independent starting records for each variant. Check the stored state before resetting. Record the build, actual outcome and evidence for each trial during PA5. The [case index](#41-case-index) gives each case's technique, priority and planned tool.

#### TC-01 Register with a valid, duplicate, or malformed email

FR-01A · UC-01 · BR-01 · High priority · Playwright

**Setup**

Start signed out with registration available. Reserve `student01@example.test` and `teacher01@example.test` and choose a valid test password.

1. Register the first address as Student and the second as Teacher in separate sessions.
2. In a fresh session, try the registered student address again.
3. Try `student01` without the @ sign.

**Expected result and final state**

Each valid address creates one account with its selected role. Both invalid attempts show an error. Exactly two accounts exist for this trial, with the original roles unchanged.

#### TC-02 Log in with correct and incorrect credentials

FR-01B · UC-02 · High priority · Playwright

**Setup**

Prepare a student account for `student01@example.test` with a known password. Use a fresh browser session for each attempt.

1. Sign in with the correct password and open **My Courses**.
2. In a separate session, use a different password for the same address, then try to open **My Courses** directly.

**Expected result and final state**

Only the correct password establishes a session and opens the student's courses. The failed attempt leaves the student signed out and the protected page inaccessible.

#### TC-03 Enforce course access for each account role

FR-01C · UC-03, UC-07 · BR-04 · NFR-02 · High priority · Playwright

**Setup**

Publish one protected `lesson.zip`. Save its URL and original bytes. Prepare separate sessions for the course owner, another teacher, an enrolled student and a pending student.

1. Request the same file in each session, then repeat signed out.
2. Attempt to publish a second valid material as each of the five requesters in P1–P5.
3. Inspect the material list and retrieve the original again as owner and enrolled student.

**Expected result and final state**

The owner can read and publish. The enrolled student can read only. All other requesters are denied both operations. Denials disclose no file and create no record. Only the owner adds a material, and the original remains readable and unchanged.

#### TC-04 Create and rename an owned course with a required name

FR-02A, FR-02B · UC-04 · BR-02 · Medium priority · Playwright

**Setup**

As a teacher, open **My Courses**. Record the original list and confirm that `Biology` and `Biology II` are unused.

1. Create `Biology`. Attempt to create another course with an empty name.
2. Rename `Biology` to `Biology II`. Attempt a second rename with an empty name.
3. Refresh **My Courses** and check the stored name and owner.

**Expected result and final state**

Both empty names are rejected. The teacher owns exactly one additional course and its saved name is `Biology II`.

#### TC-05 Delete a course only with owner confirmation

FR-02B, FR-01C · UC-04 · BR-02 · High priority · Playwright

**Setup**

Teacher A owns `Biology`. Teacher B owns a different course. Use separate sessions and save the original URL.

1. As B, attempt to rename A's course to `Physics` and then delete it.
2. As A, start deleting `Biology`, cancel, reload and open the course.
3. Repeat the deletion as A and confirm. Reload the list and retry the saved URL.

**Expected result and final state**

B's attempts and A's cancellation preserve the name, owner and access. Confirmation removes the course from the list and prevents reopening it.

#### TC-06 Request enrollment by invitation and prevent duplicate requests

FR-03C · UC-06, UC-09 · BR-03 · High priority · Playwright

**Setup**

Use a course with an active invitation and three students who have never requested access to that course.

1. Get the owner's invitation code and link. Have student A use the code and B use the link.
2. Repeat a valid request while it is pending. Have student C try an invalid code.
3. Inspect requests for all three students and try to open the course in each session.

**Expected result and final state**

A and B each have exactly one pending request. The repeat creates no duplicate. C has no request. None of the students has course access.

#### TC-07 Approve or reject a pending enrollment

FR-03A, FR-03C · UC-10 · BR-03, BR-04 · High priority · Playwright

**Setup**

Students A and B each have a pending request for the same course. Prepare one protected material in that course.

1. As the owner, approve A and reject B.
2. Check the pending list and roster. Try to open the material as A and as B.
3. Have A try to join again, then recheck the roster and pending list.

**Expected result and final state**

Both requests leave the pending list. Only A joins the roster and can open the material. The repeat creates no additional enrollment or pending request. A appears once and B is absent from the enrolled roster.

#### TC-08 Revoke course access when an enrolled student is removed

FR-03B · UC-08, UC-10 · BR-04 · High priority · Playwright

**Setup**

Choose an enrolled student on the roster. Record the course and student IDs and a protected file URL.

1. Open the file as the student to verify that the link works.
2. As the owner, remove the student and refresh the roster.
3. Retry the saved URL in the same student session.

**Expected result and final state**

The student no longer appears on the roster. The previously working URL no longer returns the file.

#### TC-09 Publish, download and delete a course material

FR-04A, FR-04B · UC-05, UC-07 · BR-05 · High priority · Playwright

**Setup**

Prepare separate owner and enrolled student sessions. The course has no material named `lesson.zip`. Keep a small, valid archive with known bytes.

1. As owner, publish `lesson.zip` and check that the item appears in the list.
2. As the student, open the material, save its URL, download it and compare every byte with the original.
3. As owner, delete the material. Refresh the list and retry the URL as the student.

**Expected result and final state**

The initial download is identical to the original. Deletion removes the item from the list and the protected URL stops serving the file.

#### TC-10 Apply the material size limits at both boundaries

FR-04A · UC-05 · BR-06 · High priority · Vitest

**Setup**

The owner can publish. Prepare inputs of 0, 1, 20,971,519, 20,971,520 and 20,971,521 bytes. Use well-formed ZIPs for the three sizes near the upper limit.

1. Measure each input. Run the size validator on all five values with the same declared type.
2. As owner, attempt to publish each near-limit archive. Try an empty upload separately. Use the one-byte value only in the validator.
3. Refresh the materials list and compare it with the accepted attempts.

**Expected result and final state**

The size validator accepts 1 through 20,971,520 bytes inclusive. Only the 20,971,519-byte and 20,971,520-byte ZIPs become materials. Empty and oversized uploads fail. Validator-only inputs create no records.

#### TC-11 Apply the same file-type policy to materials and submissions

FR-04A, FR-05B · UC-05, UC-13 · BR-06 · High priority · Vitest

**Setup**

The owner can publish and the enrolled student can submit before D. Prepare one small, well-formed sample of each approved type in [§6](#6-changes-since-pa2) and one inert `.exe` sample.

1. Try all ten samples as owner publications. Inspect the material list and saved records after each attempt.
2. Try the same ten samples as the student before D. Use an empty assignment or a different student for each trial so an existing submission cannot mask the file-type result.
3. Reopen each accepted item. For each rejected attempt, inspect the error and confirm that no record is exposed.

**Expected result and final state**

Each of the nine approved formats works on both routes. Both `.exe` attempts produce clear errors and leave no published material or accepted submission.

#### TC-12 Deny material management to students and other teachers

FR-01C, FR-04A · UC-05 · BR-04, BR-05 · High priority · Vitest

**Setup**

Start with one published material. Save its ID and bytes. Prepare a different valid archive, an enrolled student's session and another teacher's session.

1. As the student, try to delete the original and publish the second archive.
2. As the other teacher, repeat both attempts.
3. Reopen the list as owner and compare the original download with the saved bytes.

**Expected result and final state**

All four management attempts are denied. Only the original record remains, and its file is unchanged.

#### TC-13 Create a dated assignment and persist its late setting

FR-05A, FR-05D · UC-11, UC-12 · BR-07 · Medium priority · Playwright

**Setup**

Use a teacher-owned course with one enrolled student. Set deadline D to 12:00 UTC on the test date.

1. As owner, create `Worksheet 1` with deadline D and late submissions disabled. Save and reopen it.
2. Enable late submissions, save and reopen again.
3. Open the assignment list as the enrolled student and inspect the deadline.

**Expected result and final state**

Both saves preserve the deadline and selected setting. The student sees one `Worksheet 1` due at D. The final saved setting allows late work.

#### TC-14 Accept submissions just before and exactly at the deadline

FR-05B, FR-05C · UC-13 · BR-07 · High priority · Vitest

**Setup**

Fix D at 12:00 UTC. Prepare a valid `a.zip` and separate enrolled students with no existing submissions. Control the server clock for each independent attempt.

1. With late submissions disabled, submit at D−1 s and exactly D using separate students.
2. Repeat both times with late submissions enabled.
3. Reload each record, inspect its timestamp and late flag, and compare the downloaded archive with the original.

**Expected result and final state**

All four attempts succeed on time, including both submissions at D. Each student has one readable submission with the expected bytes.

#### TC-15 Apply the late setting one second after the deadline

FR-05B, FR-05C, FR-05D · UC-12, UC-13 · BR-07 · High priority · Vitest

**Setup**

Create two otherwise identical assignments due at D. Enable late work on one and disable it on the other. The enrolled student has no work on either assignment.

1. Fix the server clock at D+1 s. Submit the same valid `a.zip` to both assignments.
2. Inspect the message and current submission for each assignment. Check the late flag on the accepted work.

**Expected result and final state**

The enabled assignment accepts exactly one submission and marks it late. The disabled assignment reports the deadline restriction and has no submission.

#### TC-16 Reject a duplicate submission until the original is removed

FR-05B, FR-05E · UC-13 · BR-09 · High priority · Vitest

**Setup**

Prepare different valid archives `a.zip` and `b.zip`. Each independent trial starts with the enrolled student's own `a.zip` saved as current work.

1. Try to submit `b.zip` without withdrawing `a.zip` at D−1 s, D and D+1 s with late work both disabled and enabled. Verify the original row and bytes after each of these six attempts.
2. In four fresh trials at D−1 s and D with each late setting, withdraw `a.zip` as its owner and submit `b.zip`.
3. Refresh, count current submissions and compare the download with `b.zip`.

**Expected result and final state**

Every duplicate is denied and leaves only the readable original. Each permitted withdrawal and replacement leaves exactly one current submission with the bytes of `b.zip`.

#### TC-17 Enforce ownership and late rules when removing a submission

FR-05D, FR-05E · UC-13 · BR-07, BR-09 · High priority · Vitest

**Setup**

Prepare separate sessions for the submission owner and a second enrolled student. Start each trial with the owner's saved submission on an independent assignment.

1. As the second student, attempt removal at D−1 s, D and D+1 s under both late settings. Check the original row and file after each of the six R1 trials.
2. At D+1 s, try withdrawal as the owner with late work disabled (R4), then on a separate assignment with late work enabled (R3).
3. On the enabled assignment, submit a replacement, reload it and check the late flag and file bytes.

**Expected result and final state**

The other student cannot withdraw the work. Disabled late work preserves the original after D. Enabled late work lets the owner withdraw and replace it. Only one readable replacement remains, marked late.

#### TC-18 Reject invalid submission sizes and accept the upper limit

FR-05B · UC-13 · BR-06 · High priority · Vitest

**Setup**

Set server time before D. Use a separate enrolled student without a current submission for each size. Prepare an empty file and valid ZIPs of 20,971,519, 20,971,520 and 20,971,521 bytes.

1. Verify each byte count and submit the four files in independent trials.
2. Reload each student's current submission. Download every accepted file and compare it with the original.

**Expected result and final state**

The 20,971,519-byte and 20,971,520-byte archives are stored, linked and readable. Empty and oversized files produce errors and leave no current submission.

#### TC-19 Preserve submission integrity when storage or database saves fail

FR-05B · UC-13 · NFR-06 · High priority · Vitest

**Setup**

Use an open assignment before D, a valid `a.zip` and a different enrolled student without current work for each trial. Keep a previously accepted control submission and its original bytes.

1. Identify ten separate attempts. Interrupt four transfers, fail three object writes and force three database saves to fail after successful object writes. Restore the dependency between trials.
2. For each attempt, capture the user message and attempted storage key. Check the submission and attachment rows, inspect the file store and download the accepted control again.
3. After each database rejection, wait for cleanup and check that the newly stored file is gone before resetting the trial.

**Expected result and final state**

None of the ten failures reports success or exposes a current or partial submission. Database rejections leave no newly stored file. The control remains readable and byte-for-byte unchanged.

#### TC-20 List only assignments the student may access

FR-01C · UC-11 · BR-04 · Medium priority · Playwright

**Setup**

Course A contains A1 and course B contains B1. The student is approved in A and pending in B. Save the direct URLs for B's assignment list and B1 details.

1. Open the assignment list for A in the student's session.
2. Request B's list and B1 details directly in that same session.
3. Inspect the responses and recheck the enrollment in B.

**Expected result and final state**

A1 is visible. Neither B's list nor B1's details are disclosed. The request for B remains pending.

## 5 Requirements traceability

| PA2 requirement | Required behavior | Planned cases |
| --- | --- | --- |
| FR-01A | Register an account | [TC-01](#tc-01-register-with-a-valid-duplicate-or-malformed-email) |
| FR-01B | Sign in | [TC-02](#tc-02-log-in-with-correct-and-incorrect-credentials) |
| FR-01C | Enforce role-based access | [TC-03](#tc-03-enforce-course-access-for-each-account-role), [TC-05](#tc-05-delete-a-course-only-with-owner-confirmation), [TC-12](#tc-12-deny-material-management-to-students-and-other-teachers), [TC-20](#tc-20-list-only-assignments-the-student-may-access) |
| FR-02A | Create a course | [TC-04](#tc-04-create-and-rename-an-owned-course-with-a-required-name) |
| FR-02B | Rename or delete an owned course | [TC-04](#tc-04-create-and-rename-an-owned-course-with-a-required-name), [TC-05](#tc-05-delete-a-course-only-with-owner-confirmation) |
| FR-03A | Approve or reject enrollment | [TC-07](#tc-07-approve-or-reject-a-pending-enrollment) |
| FR-03B | Remove enrolled students | [TC-08](#tc-08-revoke-course-access-when-an-enrolled-student-is-removed) |
| FR-03C | Request enrollment | [TC-06](#tc-06-request-enrollment-by-invitation-and-prevent-duplicate-requests), [TC-07](#tc-07-approve-or-reject-a-pending-enrollment) |
| FR-04A | Publish or delete materials | [TC-09](#tc-09-publish-download-and-delete-a-course-material), [TC-10](#tc-10-apply-the-material-size-limits-at-both-boundaries), [TC-11](#tc-11-apply-the-same-file-type-policy-to-materials-and-submissions), [TC-12](#tc-12-deny-material-management-to-students-and-other-teachers) |
| FR-04B | View or download materials | [TC-09](#tc-09-publish-download-and-delete-a-course-material) |
| FR-05A | Create an assignment with due date | [TC-13](#tc-13-create-a-dated-assignment-and-persist-its-late-setting) |
| FR-05B | Submit when permitted | [TC-11](#tc-11-apply-the-same-file-type-policy-to-materials-and-submissions), [TC-14](#tc-14-accept-submissions-just-before-and-exactly-at-the-deadline), [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline), [TC-16](#tc-16-reject-a-duplicate-submission-until-the-original-is-removed), [TC-18](#tc-18-reject-invalid-submission-sizes-and-accept-the-upper-limit), [TC-19](#tc-19-preserve-submission-integrity-when-storage-or-database-saves-fail) |
| FR-05C | Mark accepted late work | [TC-14](#tc-14-accept-submissions-just-before-and-exactly-at-the-deadline), [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline) |
| FR-05D | Set late-submission policy | [TC-13](#tc-13-create-a-dated-assignment-and-persist-its-late-setting), [TC-15](#tc-15-apply-the-late-setting-one-second-after-the-deadline), [TC-17](#tc-17-enforce-ownership-and-late-rules-when-removing-a-submission) |
| FR-05E | Remove and resubmit own work | [TC-16](#tc-16-reject-a-duplicate-submission-until-the-original-is-removed), [TC-17](#tc-17-enforce-ownership-and-late-rules-when-removing-a-submission) |

## 6 Changes since PA2

PA2 left the permitted upload formats open. PA4 approved one **BR-06** list for course materials and assignment submissions. Both routes must accept `.zip`, `.jpg`, `.jpeg`, `.png`, `.pdf`, `.docx`, `.pptx`, `.xlsx` and `.txt`. This decision supersedes the earlier pending note in PA4 §2.5.3.

The change affects FR-04A, FR-05B, UC-05, UC-13 and [TC-11](#tc-11-apply-the-same-file-type-policy-to-materials-and-submissions). Use the same samples for each route so the results are comparable.

[Back to the case index](#41-case-index)
