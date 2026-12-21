The Pinia stores use option syntax. Load actions cache records returned by the API in store state. Where a signature differs from the text below, see [`frontend-integration.md`](../frontend-integration.md).

## Teacher courses

- `load(teacherId)` caches the teacher’s courses in `courses`.
- `add(params)` creates a course and generates its invite code.
- `update(id, params)` changes the course name or description.
- `delete(id)` removes the course and its enrollments, content, assignments, submissions, and posts.

## Course details

- `load(courseId)` sets `course` to the matching course, or `null` if none exists.

## Student enrollments

- `load(studentId)` caches the student’s enrollments in `enrollments`.
- `add(studentId, inviteCode)` requests enrollment. A rejected student can reapply. Pending and approved requests block duplicates.

## Course enrollments

- `load(courseId)` caches the course roster in `enrollments`.
- `approve(courseId, studentId)` approves a pending request and sets the enrollment date.
- `reject(courseId, studentId)` rejects a pending request.
- `delete(courseId, studentId)` removes the student’s enrollment.

## Course contents

- `load(courseId)` caches course materials in `contents`.
- `add(params)` publishes a material with its attachments.
- `update(id, changes)` edits the name, description, or attached files.
- `removeAttachments(id, fileIds)` detaches the selected files.
- `delete(id)` removes the material.

## Course assignments

- `load(courseId)` caches the course’s assignments in `assignments`.
- `add(params)` creates an assignment with a deadline, late-submission policy, and files.
- `update(id, params)` edits the name, description, deadline, late policy, or files.
- `removeAttachments(id, fileIds)` detaches the selected files.
- `delete(id)` removes the assignment and its submissions.

## Student submission

- `loadForStudent(studentId)` caches all of the student’s submissions in `studentSubmissions`.
- `load(assignmentId, studentId)` sets `submission` to the student’s work for one assignment, or `null`.
- `add(params)` records one file for an approved student, subject to the assignment’s deadline and late policy.
- `delete(id)` withdraws a submission when the deadline and late policy allow it.

## Assignment submissions

- `load(context)` returns the assignment and caches its `submissions` for the course teacher. The context contains `courseId` and `assignmentId`. The session identifies the teacher.
- `grade(context, id, params)` saves the teacher’s score and feedback and sets the grading time.

## Course discussion

- `load(courseId)` caches discussion posts and replies in `posts`.
- `add(params)` lets the course teacher or an approved student create a post or reply in the course.
- `delete(id)` removes a post if it has no replies.

## User notifications

- `load()` caches the recipient’s notifications in `notifications`.
- `delete(id)` removes one notification.
