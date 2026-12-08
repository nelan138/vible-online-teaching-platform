## Schema

User(id, name, email, passwordHash, role, bio, avatarUrl, [additonaly properties if needed for chosen method of user authentication])

Course(id, name, description, inviteCode, teacherId)

Enrollment(status, enrolledAt, courseId, studentId)

Content(id, type, name, description, publishedAt, courseId)

<!-- Changeg from File -> Attachment because Javascript has a File type with the same name -->

Attachment(id, storageKey, name, uploadedAt, mimeType, sizeBytes)

ContentAttachment(contentId, attachmentId)

Assignment(id, name, description, dueDate, createdAt, allowLate, courseId)

AssignmentAttachment(assignmentId, attachmentId)

Submission(id, submittedAt, score, feedback, gradedAt, assignmentId, studentId, attachmentId)

DiscussionPost(id, body, postedAt, courseId, userId, parentPostId)

Notification(id, title, body, sentAt, recipientId)

## Notes

### Primary and foreign keys

Each FK is required unless marked optional. Parentheses denote a composite key.

| Table                | Primary key (PK)               | Foreign keys (FK)                                                                         |
| -------------------- | ------------------------------ | ----------------------------------------------------------------------------------------- |
| User                 | `id`                           | —                                                                                         |
| Course               | `id`                           | `teacherId → User.id`                                                                     |
| Enrollment           | `(courseId, studentId)`        | `courseId → Course.id`, `studentId → User.id`                                             |
| Content              | `id`                           | `courseId → Course.id`                                                                    |
| Attachment           | `id`                           | —                                                                                         |
| ContentAttachment    | `(contentId, attachmentId)`    | `contentId → Content.id`, `attachmentId → Attachment.id`                                  |
| Assignment           | `id`                           | `courseId → Course.id`                                                                    |
| AssignmentAttachment | `(assignmentId, attachmentId)` | `assignmentId → Assignment.id`, `attachmentId → Attachment.id`                            |
| Submission           | `id`                           | `assignmentId → Assignment.id`, `studentId → User.id`, `attachmentId → Attachment.id`     |
| DiscussionPost       | `id`                           | `courseId → Course.id`, `userId → User.id`, `parentPostId → DiscussionPost.id` (optional) |
| Notification         | `id`                           | `recipientId → User.id`                                                                   |

### Constraints

- **Accounts and courses.** Require a unique `User.email` and exactly one role, either `teacher` or `student`. Require a course name and a unique `Course.inviteCode`. The course owner must have the teacher role.
- **Enrollment.** A request starts as `pending`. The course teacher can change it to `approved` or `rejected`. Set `enrolledAt` on approval. The composite PK allows one current enrollment record per student per course.
- **Attachments.** Require a unique `storageKey`. Material and submission uploads must contain 1–20,971,520 bytes (20 MiB maximum) and use a permitted file type.
- **Submissions.** Require a unique `(assignmentId, studentId)` pair. Only an approved student in the assignment’s course may submit. A submission is late when `submittedAt > dueDate`. After the deadline, allow submission or removal only when `allowLate` is true.
- **Grading.** Leave `score`, `feedback`, and `gradedAt` empty for new submissions. Only the assignment’s course teacher may grade them.
- **Discussion.** The course teacher and approved students may post. A top-level post has an empty `parentPostId`. A reply must reference a post in the same course.
- Teacher may use Discussion for Announcement (no need for announcement table)
