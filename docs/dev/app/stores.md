# Pinia stores

## Documentation conventions

Follow the [store conventions](../conventions/app.md#stores) for API calls and state management.

Copy this template under **Reference** for each store. Use its exported name and list every state field, getter, and action. Include parameter types, return types, and cache changes. Use `None` for empty fields, `?` for optional properties, and `| null` for nullable values.

Only the latest list load may replace its cache. Switching courses clears the previous course’s records before fetching the new ones. The session identifies the caller. Teacher and student IDs passed to load actions label cached data. `File` means a browser file. The stores upload course files before sending attachment IDs to the API.

```md
### useExampleStore

Brief responsibility.

- **State:** `property: Type`
- **Getters:** `getterName` — purpose
- **Actions:**
  - `actionName(param: Type): Promise<Type>` — behavior and state changes
```

## Reference

### useTeacherCoursesStore

Manages the signed-in teacher’s courses.

- **State:** `teacherId: string | null`, `courses: Course[]`
- **Getters:** None
- **Actions:**
  - `load(teacherId: string): Promise<void>` — Replace the cached course list.
  - `add(params: { name: string, description: string }): Promise<Course>` — Append and return the course with its server-generated invite code.
  - `update(id: string, params: { name?: string, description?: string }): Promise<Course>` — Return the updated course and replace it if cached.
  - `delete(id: string): Promise<void>` — Delete the course and remove it from the list.

### useCourseDetailsStore

Tracks the course currently being viewed.

- **State:** `course: Course | null`
- **Getters:** None
- **Actions:**
  - `download(attachmentId: string): Promise<Blob>` — Return the original bytes of text and binary files as a Blob without caching them. Preserve API error messages and codes on failure.
  - `load(courseId: string): Promise<void>` — Set `course` to the result or to `null` on 403 or 404. Other errors propagate.

### useStudentEnrollmentsStore

Tracks the signed-in student’s enrollment requests and courses.

- **State:** `studentId: string | null`, `enrollments: Enrollment[]`
- **Getters:** None
- **Actions:**
  - `load(studentId: string): Promise<void>` — Replace the enrollment list.
  - `add(studentId: string, inviteCode: string): Promise<Enrollment>` — Request enrollment and replace any previous entry for the course. Only rejected requests can be retried. The session determines the student.

### useCourseEnrollmentsStore

Manages the read-only participant list and the teacher’s enrollment records for one course. Each load clears both lists before fetching.

- **State:** `courseId: string | null`, `enrollments: Enrollment[]`, `participants: CourseParticipant[]`
- **Getters:** None
- **Actions:**
  - `load(courseId: string): Promise<void>` — Select the course and fetch all enrollment records for the teacher.
  - `loadParticipants(courseId: string): Promise<void>` — Select the course and fetch the names and IDs of approved students.
  - `approve(courseId: string, studentId: string): Promise<Enrollment>` — Call `review` to approve a pending request.
  - `reject(courseId: string, studentId: string): Promise<Enrollment>` — Call `review` to reject a pending request.
  - `review(courseId: string, studentId: string, status: "approved" | "rejected"): Promise<Enrollment>` — Save the decision and replace the matching roster entry if this course is selected.
  - `delete(courseId: string, studentId: string): Promise<void>` — Remove the enrollment and drop it from the selected course’s roster.

### useCourseContentsStore

Manages course materials and their attachments.

- **State:** `courseId: string | null`, `contents: Content[]`
- **Getters:** None
- **Actions:**
  - `load(courseId: string): Promise<void>` — Select the course and fetch its materials.
  - `add(params: { courseId: string, name: string, description: string, files: File[] }): Promise<Content>` — Create the material and append it if its course is selected.
  - `update(id: string, changes: { name?: string, description?: string, files?: File[] }): Promise<Content>` — Edit a loaded material, append any new files, and replace the cached record.
  - `removeAttachments(id: string, fileIds: string[]): Promise<void>` — Remove each file from the cached material as its deletion succeeds.
  - `delete(id: string): Promise<void>` — Delete the loaded material and remove it from the list.
  - `courseIdOf(id: string): string` — Return the material’s course ID or throw if the material is missing from the cache.
  - `replace(content: Content): void` — Replace the matching cached material if present.

### useCourseAssignmentsStore

Manages course assignments and converts deadlines to ISO 8601 before saving.

- **State:** `courseId: string | null`, `assignments: Assignment[]`
- **Getters:** None
- **Actions:**
  - `load(courseId: string): Promise<void>` — Select the course and fetch its assignments.
  - `add(params: { courseId: string, name: string, description: string, dueDate: string, allowLate: boolean, files: File[] }): Promise<Assignment>` — Create the assignment and append it if its course is selected.
  - `update(id: string, changes: { name?: string, description?: string, dueDate?: string, allowLate?: boolean, files?: File[] }): Promise<Assignment>` — Edit a loaded assignment, append any new files, and replace the cached record.
  - `removeAttachments(id: string, fileIds: string[]): Promise<void>` — Remove each file from the cached assignment as its deletion succeeds.
  - `delete(id: string): Promise<void>` — Delete the loaded assignment and its submissions and remove it from the list.
  - `courseIdOf(id: string): string` — Return the assignment’s course ID or throw if the assignment is missing from the cache.

### useStudentSubmissionStore

Tracks one assignment submission and the signed-in student’s full submission list.

- **State:** `assignmentId: string | null`, `studentId: string | null`, `submission: Submission | null`, `listedStudentId: string | null`, `studentSubmissions: Submission[]`
- **Getters:** None
- **Actions:**
  - `loadForStudent(studentId: string): Promise<void>` — Set `listedStudentId` and refresh `studentSubmissions`.
  - `load(assignmentId: string, studentId: string): Promise<void>` — Set both IDs and load the matching submission or `null`.
  - `add(params: { assignmentId: string, attachment: File }): Promise<Submission>` — Submit one file, update the list, and refresh `submission` if the assignment matches. Withdraw existing work first.
  - `delete(id: string): Promise<void>` — Withdraw a cached submission and clear it from both views.

### useAssignmentSubmissionsStore

Supports teacher grading. Both actions use `context.assignmentId` to select the API route.

- **State:** `assignmentId: string | null`, `submissions: Submission[]`
- **Getters:** None
- **Actions:**
  - `load(context: { courseId: string, assignmentId: string }): Promise<Assignment>` — Check that the assignment belongs to the requested course, cache its ID and submissions, and return it.
  - `grade(context: { courseId: string, assignmentId: string }, id: string, params: { score: number, feedback: string | null }): Promise<Submission>` — Grade a loaded submission, update the cached row if still present, and return the submission.

### useCourseDiscussionStore

Tracks posts and replies for one course.

- **State:** `courseId: string | null`, `posts: DiscussionPost[]`
- **Getters:** None
- **Actions:**
  - `load(courseId: string): Promise<void>` — Select the course and fetch its posts.
  - `add(params: { courseId: string, parentPostId: string | null, body: string, isAnnouncement?: boolean }): Promise<DiscussionPost>` — Create a post or reply and append it if the course is selected.
  - `delete(id: string): Promise<void>` — Delete a loaded post without replies and remove it from the list.

### useUserNotificationsStore

Manages the signed-in user’s notifications.

- **State:** `notifications: Notification[]`
- **Getters:** None
- **Actions:**
  - `load(): Promise<void>` — Refresh the notification list.
  - `delete(id: string): Promise<void>` — Dismiss the notification and remove it from the list.
