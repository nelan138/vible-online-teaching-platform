# HTTP API

## Documentation conventions

Follow the [API handler conventions](../conventions/server.md#api-handlers) when implementing a route.

Copy this template under **Reference** for each [route](../../../src/web/server/api). Write path parameters as `:id` in the heading. **Input** covers the request body and **Output** the successful response body. Use `None` for an empty body, `?` for optional fields, and `| null` for nullable values. See the [request schemas](../../../src/web/shared/schemas.ts) and [response types](../../../src/web/shared/types).

- A course member is the course owner or an approved student. The owner is the teacher who created the course.
- Send writes from the app origin with `X-Requested-With: XMLHttpRequest`. For edits, supply at least one field.
- A write rejected with `SESSION_REVOKED` clears the session cookies. Sign in again.
- For raw uploads, send one [supported file](../../../src/web/shared/upload.ts) up to 20 MiB with `Content-Type`, `Content-Length`, and a percent-encoded `X-File-Name`. Send `.txt` files as nonempty UTF-8 plain text with `Content-Type: text/plain`.
- Invalid UTF-8, including a truncated final character, and binary control bytes in `.txt` files return HTTP 415.

```md
### METHOD /api/resource/:id

- **Purpose:** Brief description
- **Access:** Who may perform the operation
- **Input:** `{ property: Type }`
- **Output:** `Type`
```

## Reference

### GET /api/health

- **Purpose:** Check that the API responds.
- **Access:** Public
- **Input:** None
- **Output:** `{ ok: true }`

### POST /api/auth/register

- **Purpose:** Create an account and set session cookies.
- **Access:** Public
- **Input:** `{ email: string, password: string, role: "student" | "teacher", name?: string }`
- **Output:** `{ user: User }`

### POST /api/auth/login

- **Purpose:** Sign in and set session cookies.
- **Access:** Public
- **Input:** `{ email: string, password: string }`
- **Output:** `{ user: User }`

### GET /api/auth/me

- **Purpose:** Get the current profile.
- **Access:** Signed-in user
- **Input:** None
- **Output:** `User`

### POST /api/auth/refresh

- **Purpose:** Renew the session and rotate the refresh token.
- **Access:** Valid refresh cookie
- **Input:** None
- **Output:** `{ user: User }`

### POST /api/auth/logout

- **Purpose:** Revoke the supplied refresh token and clear session cookies.
- **Access:** Public
- **Input:** None
- **Output:** None

### GET /api/courses

- **Purpose:** List courses owned by the signed-in teacher.
- **Access:** Teacher
- **Input:** None
- **Output:** `Course[]`

### POST /api/courses

- **Purpose:** Create a course and generate an invite code.
- **Access:** Teacher
- **Input:** `{ name: string, description?: string }`
- **Output:** `Course`

### GET /api/courses/:courseId

- **Purpose:** Get course details, including the invite code that members can share. Joining still requires teacher approval.
- **Access:** Course member
- **Input:** None
- **Output:** `Course`

### PATCH /api/courses/:courseId

- **Purpose:** Edit the course name or description.
- **Access:** Course owner
- **Input:** `{ name?: string, description?: string }`
- **Output:** `Course`

### DELETE /api/courses/:courseId

- **Purpose:** Delete the course and its dependent records.
- **Access:** Course owner
- **Input:** None
- **Output:** None

### GET /api/enrollments

- **Purpose:** List the student’s enrollments and requests.
- **Access:** Student
- **Input:** None
- **Output:** `Enrollment[]`

### POST /api/enrollments

- **Purpose:** Request enrollment or reapply after rejection.
- **Access:** Student
- **Input:** `{ inviteCode: string }`
- **Output:** `Enrollment`

### GET /api/courses/:courseId/participants

- **Purpose:** List approved students by name. Course details provide the teacher’s name.
- **Access:** Course member
- **Input:** None
- **Output:** `CourseParticipant[]` with only `studentId` and `studentName`.

### GET /api/courses/:courseId/enrollments

- **Purpose:** List the course roster and enrollment requests.
- **Access:** Course owner
- **Input:** None
- **Output:** `Enrollment[]`

### PATCH /api/courses/:courseId/enrollments/:studentId

- **Purpose:** Decide a pending enrollment request.
- **Access:** Course owner
- **Input:** `{ status: "approved" | "rejected" }`
- **Output:** `Enrollment`

### DELETE /api/courses/:courseId/enrollments/:studentId

- **Purpose:** Remove a student’s enrollment record.
- **Access:** Course owner
- **Input:** None
- **Output:** None

### PUT /api/courses/:courseId/attachments

- **Purpose:** Upload a file for later use in `attachmentIds` on a material or assignment.
- **Access:** Course owner
- **Input:** `Raw file bytes`
- **Output:** `Attachment`

### GET /api/attachments/:attachmentId

- **Purpose:** Download a file.
- **Access:** Course members for materials and assignments. The submitter or course owner for submissions. The uploader for unattached files.
- **Input:** None
- **Output:** `Raw file bytes`

### GET /api/courses/:courseId/contents

- **Purpose:** List course materials with their files.
- **Access:** Course member
- **Input:** None
- **Output:** `Content[]`

### POST /api/courses/:courseId/contents

- **Purpose:** Publish a material with optional uploaded files.
- **Access:** Course owner
- **Input:** `{ name: string, description?: string, attachmentIds?: string[] }`
- **Output:** `Content`

### PATCH /api/courses/:courseId/contents/:contentId

- **Purpose:** Edit a material or append uploaded files.
- **Access:** Course owner
- **Input:** `{ name?: string, description?: string, attachmentIds?: string[] }`
- **Output:** `Content`

### DELETE /api/courses/:courseId/contents/:contentId/attachments/:attachmentId

- **Purpose:** Detach one file from the material.
- **Access:** Course owner
- **Input:** None
- **Output:** None

### DELETE /api/courses/:courseId/contents/:contentId

- **Purpose:** Delete the material and its file links.
- **Access:** Course owner
- **Input:** None
- **Output:** None

### GET /api/courses/:courseId/assignments

- **Purpose:** List assignments with their deadlines and files.
- **Access:** Course member
- **Input:** None
- **Output:** `Assignment[]`

### GET /api/courses/:courseId/assignments/:assignmentId

- **Purpose:** Get one assignment with its files.
- **Access:** Course member
- **Input:** None
- **Output:** `Assignment`

### POST /api/courses/:courseId/assignments

- **Purpose:** Create an assignment. Use an ISO 8601 deadline with a time zone offset or `Z`.
- **Access:** Course owner
- **Input:** `{ name: string, description?: string, dueDate: string, allowLate?: boolean, attachmentIds?: string[] }`
- **Output:** `Assignment`

### PATCH /api/courses/:courseId/assignments/:assignmentId

- **Purpose:** Edit assignment details or append uploaded files.
- **Access:** Course owner
- **Input:** `{ name?: string, description?: string, dueDate?: string, allowLate?: boolean, attachmentIds?: string[] }`
- **Output:** `Assignment`

### DELETE /api/courses/:courseId/assignments/:assignmentId/attachments/:attachmentId

- **Purpose:** Detach one file from the assignment.
- **Access:** Course owner
- **Input:** None
- **Output:** None

### DELETE /api/courses/:courseId/assignments/:assignmentId

- **Purpose:** Delete the assignment and its submissions.
- **Access:** Course owner
- **Input:** None
- **Output:** None

### GET /api/submissions

- **Purpose:** List the student’s submissions, newest first.
- **Access:** Student
- **Input:** None
- **Output:** `Submission[]`

### GET /api/assignments/:assignmentId/submissions/me

- **Purpose:** Get the student’s own submission, if any.
- **Access:** Approved student in the course
- **Input:** None
- **Output:** `Submission` if present. Otherwise, `204 No Content` with an empty body.

### PUT /api/assignments/:assignmentId/submissions/me

- **Purpose:** Submit one file. Withdraw any existing submission first. After the deadline, `allowLate` must be true.
- **Access:** Approved student in the course
- **Input:** `Raw file bytes`
- **Output:** `Submission`

### DELETE /api/assignments/:assignmentId/submissions/:submissionId

- **Purpose:** Withdraw the submission and its grade. After the deadline, `allowLate` must be true.
- **Access:** Approved student in the course who submitted the file
- **Input:** None
- **Output:** None

### GET /api/assignments/:assignmentId/submissions

- **Purpose:** Get the assignment and all submissions for grading.
- **Access:** Course owner
- **Input:** None
- **Output:** `{ assignment: Assignment, submissions: Submission[] }`

### PATCH /api/assignments/:assignmentId/submissions/:submissionId

- **Purpose:** Record or revise a grade and notify the student. Omitted feedback clears previous feedback.
- **Access:** Course owner
- **Input:** `{ score: number, feedback?: string | null }`
- **Output:** `Submission`

### GET /api/courses/:courseId/posts

- **Purpose:** List posts and replies in the course.
- **Access:** Course member
- **Input:** None
- **Output:** `DiscussionPost[]`

### POST /api/courses/:courseId/posts

- **Purpose:** Create a post or reply to a post in this course. Only top-level posts can be announcements.
- **Access:** Course member. Only the owner may post announcements.
- **Input:** `{ body: string, parentPostId?: string | null, isAnnouncement?: boolean }`
- **Output:** `DiscussionPost`

### DELETE /api/courses/:courseId/posts/:postId

- **Purpose:** Delete a post that has no replies.
- **Access:** Course owner or author who is still a course member
- **Input:** None
- **Output:** None

### GET /api/notifications

- **Purpose:** List the user’s notifications, newest first.
- **Access:** Signed-in user
- **Input:** None
- **Output:** `Notification[]`

### DELETE /api/notifications/:notificationId

- **Purpose:** Dismiss one notification.
- **Access:** Notification recipient
- **Input:** None
- **Output:** None
