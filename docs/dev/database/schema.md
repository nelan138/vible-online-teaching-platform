# Database schema

## Documentation conventions

Copy this template under **Reference** for each table. Use the SQL names from the [Drizzle schema](../../../src/web/server/db/schema) in column order. A trailing `?` marks a nullable column. Parentheses group a composite key. Use `None` for empty fields.

List database constraints beyond the keys, including unique indexes, checks, and enum values. Foreign keys use `ON DELETE CASCADE` unless specified otherwise.

```md
### table_name

`table_name(column_1, column_2, column_3?)`

- **PK:** `column_1`
- **FK:** `column_2 → other_table.id`
- **Constraints:** Unique values, checks, or permitted enum values.
```

## Reference

### users

`users(id, email, password_hash, name, role, token_version, created_at)`

- **PK:** `id`
- **FK:** None
- **Constraints:** `lower(email)` is unique. `role` is `student` or `teacher`.

### refresh_tokens

`refresh_tokens(id, user_id, token_hash, expires_at, revoked_at?, created_at)`

- **PK:** `id`
- **FK:** `user_id → users.id`
- **Constraints:** `token_hash` is unique.

### courses

`courses(id, teacher_id, title, description, invite_code, created_at)`

- **PK:** `id`
- **FK:** `teacher_id → users.id`
- **Constraints:** `invite_code` is unique.

### enrollments

`enrollments(course_id, student_id, status, requested_at, decided_at?)`

- **PK:** `(course_id, student_id)`
- **FK:** `course_id → courses.id`, `student_id → users.id`
- **Constraints:** `status` is `pending`, `approved`, or `rejected`.

### attachments

`attachments(id, uploader_id, storage_key, file_name, mime_type, size_bytes, created_at)`

- **PK:** `id`
- **FK:** `uploader_id → users.id`
- **Constraints:** `storage_key` is unique. `size_bytes` must be between 1 and 20,971,520 inclusive.

### contents

`contents(id, course_id, title, body, created_at)`

- **PK:** `id`
- **FK:** `course_id → courses.id`
- **Constraints:** None

### content_attachments

`content_attachments(content_id, attachment_id)`

- **PK:** `(content_id, attachment_id)`
- **FK:** `content_id → contents.id`, `attachment_id → attachments.id`
- **Constraints:** None

### assignments

`assignments(id, course_id, title, description, due_at, allow_late, created_at)`

- **PK:** `id`
- **FK:** `course_id → courses.id`
- **Constraints:** None

### assignment_attachments

`assignment_attachments(assignment_id, attachment_id)`

- **PK:** `(assignment_id, attachment_id)`
- **FK:** `assignment_id → assignments.id`, `attachment_id → attachments.id`
- **Constraints:** None

### submissions

`submissions(id, assignment_id, student_id, attachment_id, submitted_at, is_late, score?, feedback?, graded_at?)`

- **PK:** `id`
- **FK:** `assignment_id → assignments.id`, `student_id → users.id`, `attachment_id → attachments.id ON DELETE NO ACTION`
- **Constraints:** `(assignment_id, student_id)` is unique. A recorded `score` must be nonnegative and fit `numeric(6, 2)`.

### discussion_posts

`discussion_posts(id, course_id, author_id, parent_id?, body, is_announcement, created_at)`

- **PK:** `id`
- **FK:** `course_id → courses.id`, `author_id → users.id`, `parent_id → discussion_posts.id`
- **Constraints:** Announcements require `parent_id IS NULL`.

### notifications

`notifications(id, user_id, course_id?, type, body, read_at?, created_at)`

- **PK:** `id`
- **FK:** `user_id → users.id`, `course_id → courses.id`
- **Constraints:** None
