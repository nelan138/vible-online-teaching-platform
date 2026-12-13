Expected data operations for the frontend, with suggested HTTP methods. Inputs assume the acting user is known. `File` represents a file to upload. See the [shared record types](../../../src/shared/types) and [database constraints](schema.md).

## Create a course

- **Method:** `POST`
- **Purpose:** Create a course for the signed-in teacher.
- **Tables involved:** `Course`, `User`
- **Input:** `{ name: string, description?: string }`
- **Output:** `Course: { id: string, name: string, description: string, teacherId: string, teacherName: string, inviteCode: string }`
- **Used by:** Add course form on My Courses.

## List a teacher’s courses

- **Method:** `GET`
- **Purpose:** Show courses owned by the signed-in teacher.
- **Tables involved:** `Course`, `User`
- **Input:** None
- **Output:**

  ```text
  Array<{
    id: string
    name: string
    description: string
    inviteCode?: string
    teacherId: string
    teacherName: string
  }>
  ```

- **Used by:** My Courses, Dashboard, and course navigation.

## Get course details

- **Method:** `GET`
- **Purpose:** Load a course’s name, description, and owner.
- **Tables involved:** `Course`, `User`
- **Input:** `{ courseId: string }`
- **Output:**

  ```text
  Course: {
    id: string
    name: string
    description: string
    inviteCode?: string
    teacherId: string
    teacherName: string
  } | null
  ```

- **Used by:** Course page, roster, and course actions.

## Update a course

- **Method:** `PATCH`
- **Purpose:** Change a course’s name or description.
- **Tables involved:** `Course`, `User`
- **Input:** `{ courseId: string, name?: string, description?: string }`
- **Output:**

  ```text
  Course: {
    id: string
    name: string
    description: string
    inviteCode?: string
    teacherId: string
    teacherName: string
  }
  ```

- **Used by:** Rename course form on My Courses.

## Delete a course

- **Method:** `DELETE`
- **Purpose:** Remove a course and its enrollments, content, assignments, submissions, and discussion posts.
- **Tables involved:** `Course`, `Enrollment`, `Content`, `ContentAttachment`, `Assignment`, `AssignmentAttachment`, `Submission`, `Attachment`, `DiscussionPost`
- **Input:** `{ courseId: string }`
- **Output:** `void`
- **Used by:** Delete courses dialog on My Courses, once per selected course.

## Request enrollment

- **Method:** `POST`
- **Purpose:** Request to join a course by invite code. A new request starts pending, with one enrollment per student and course.
- **Tables involved:** `Enrollment`, `Course`, `User`
- **Input:** `{ inviteCode: string }`
- **Output:** `Enrollment: { courseId: string, courseName: string, description: string, teacherId: string, teacherName: string, studentId: string, studentName: string, studentEmail: string, status: "pending", enrolledAt: null }`
- **Used by:** `studentEnrollments.add` (store only).

## List a student’s enrollments

- **Method:** `GET`
- **Purpose:** Show the signed-in student’s courses and enrollment status.
- **Tables involved:** `Enrollment`, `Course`, `User`
- **Input:** None
- **Output:**

  ```text
  Array<{
    studentId: string
    studentName: string
    studentEmail: string
    courseId: string
    courseName: string
    description: string
    teacherId: string
    teacherName: string
  } & (
    | { status: "approved", enrolledAt: string }
    | { status: "pending" | "rejected", enrolledAt: null }
  )>
  ```

- **Used by:** My Courses, Dashboard, and course navigation.

## List course enrollments

- **Method:** `GET`
- **Purpose:** Show the students and requests on a course roster.
- **Tables involved:** `Enrollment`, `Course`, `User`
- **Input:** `{ courseId: string }`
- **Output:**

  ```text
  Array<{
    studentId: string
    studentName: string
    studentEmail: string
    courseId: string
    courseName: string
    description: string
    teacherId: string
    teacherName: string
  } & (
    | { status: "approved", enrolledAt: string }
    | { status: "pending" | "rejected", enrolledAt: null }
  )>
  ```

- **Used by:** Participants page.

## Review an enrollment request

- **Method:** `PATCH`
- **Purpose:** Let the course teacher approve or reject a pending request. Approval sets the enrollment date.
- **Tables involved:** `Enrollment`, `Course`, `User`
- **Input:** `{ courseId: string, studentId: string, status: "approved" | "rejected" }`
- **Output:**

  ```text
  Enrollment: {
    studentId: string
    studentName: string
    studentEmail: string
    courseId: string
    courseName: string
    description: string
    teacherId: string
    teacherName: string
  } & (
    | { status: "approved", enrolledAt: string }
    | { status: "rejected", enrolledAt: null }
  )
  ```

- **Used by:** Approve and Reject actions on the Participants page.

## Remove an enrollment

- **Method:** `DELETE`
- **Purpose:** Remove a student’s enrollment from a course.
- **Tables involved:** `Enrollment`, `Course`
- **Input:** `{ courseId: string, studentId: string }`
- **Output:** `void`
- **Used by:** Remove action on the Participants page.

## List course content

- **Method:** `GET`
- **Purpose:** Show published course content with its attachments.
- **Tables involved:** `Content`, `Course`, `ContentAttachment`, `Attachment`
- **Input:** `{ courseId: string }`
- **Output:**

  ```text
  Array<{
    id: string
    courseId: string
    courseName: string
    type: string
    name: string
    description: string
    publishedAt: string
    files: Array<{
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }>
  }>
  ```

- **Used by:** Content section on the course page.

## Publish course content

- **Method:** `POST`
- **Purpose:** Add a material and its files to a course.
- **Tables involved:** `Content`, `Course`, `ContentAttachment`, `Attachment`
- **Input:** `{ courseId: string, type: string, name: string, description: string, files: File[] }`
- **Output:**

  ```text
  Content: {
    id: string
    courseId: string
    courseName: string
    type: string
    name: string
    description: string
    publishedAt: string
    files: Array<{
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }>
  }
  ```

- **Used by:** `courseContents.add` (store only).

## Update course content

- **Method:** `PATCH`
- **Purpose:** Edit a material’s name, description, or attached files.
- **Tables involved:** `Content`, `Course`, `ContentAttachment`, `Attachment`
- **Input:** `{ contentId: string, name?: string, description?: string, files?: Attachment[] }`
- **Output:** `void`
- **Used by:** Course content card actions.

## Remove content attachments

- **Method:** `DELETE`
- **Purpose:** Detach selected files while keeping the material.
- **Tables involved:** `Content`, `Course`, `ContentAttachment`
- **Input:** `{ contentId: string, fileIds: string[] }`
- **Output:** `void`
- **Used by:** Remove attachment(s) action on a content card.

## Delete course content

- **Method:** `DELETE`
- **Purpose:** Remove a material from a course.
- **Tables involved:** `Content`, `Course`, `ContentAttachment`, `Attachment`
- **Input:** `{ contentId: string }`
- **Output:** `void`
- **Used by:** Delete action on a content card.

## List course assignments

- **Method:** `GET`
- **Purpose:** Show a course’s assignments, deadlines, late policies, and files.
- **Tables involved:** `Assignment`, `Course`, `AssignmentAttachment`, `Attachment`
- **Input:** `{ courseId: string }`
- **Output:**

  ```text
  Array<{
    id: string
    courseId: string
    courseName: string
    name: string
    description: string
    createdAt: string
    dueDate: string
    allowLate: boolean
    files: Array<{
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }>
  }>
  ```

- **Used by:** Assignments section on the course page.

## Create an assignment

- **Method:** `POST`
- **Purpose:** Add an assignment with a deadline and late-submission policy.
- **Tables involved:** `Assignment`, `Course`, `AssignmentAttachment`, `Attachment`
- **Input:** `{ courseId: string, name: string, description: string, dueDate: string, allowLate: boolean, files: File[] }`
- **Output:**

  ```text
  Assignment: {
    id: string
    courseId: string
    courseName: string
    name: string
    description: string
    createdAt: string
    dueDate: string
    allowLate: boolean
    files: Array<{
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }>
  }
  ```

- **Used by:** `courseAssignments.add` (store only).

## Update an assignment

- **Method:** `PATCH`
- **Purpose:** Edit assignment details, the deadline, the late policy, or attached files.
- **Tables involved:** `Assignment`, `Course`, `AssignmentAttachment`, `Attachment`
- **Input:** `{ assignmentId: string, name?: string, description?: string, dueDate?: string, allowLate?: boolean, files?: Attachment[] }`
- **Output:**

  ```text
  Assignment: {
    id: string
    courseId: string
    courseName: string
    name: string
    description: string
    createdAt: string
    dueDate: string
    allowLate: boolean
    files: Array<{
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }>
  }
  ```

- **Used by:** Assignment card actions.

## Remove assignment attachments

- **Method:** `DELETE`
- **Purpose:** Detach selected files while keeping the assignment.
- **Tables involved:** `Assignment`, `Course`, `AssignmentAttachment`
- **Input:** `{ assignmentId: string, fileIds: string[] }`
- **Output:** `void`
- **Used by:** Remove attachment(s) action on an assignment card.

## Delete an assignment

- **Method:** `DELETE`
- **Purpose:** Remove the assignment and its submissions.
- **Tables involved:** `Assignment`, `Course`, `AssignmentAttachment`, `Submission`, `Attachment`
- **Input:** `{ assignmentId: string }`
- **Output:** `void`
- **Used by:** Delete action on an assignment card.

## List a student’s submissions

- **Method:** `GET`
- **Purpose:** Show which assignments the signed-in student has submitted and the file for each.
- **Tables involved:** `Submission`, `User`, `Attachment`
- **Input:** None
- **Output:**

  ```text
  Array<{
    id: string
    assignmentId: string
    studentId: string
    studentName: string
    attachment: {
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }
    submittedAt: string
    score: number | null
    feedback: string | null
    gradedAt: string | null
  }>
  ```

- **Used by:** Submission badges and files on the course page.

## Get a student’s assignment submission

- **Method:** `GET`
- **Purpose:** Find the signed-in student’s submission for one assignment.
- **Tables involved:** `Submission`, `User`, `Attachment`
- **Input:** `{ assignmentId: string }`
- **Output:**

  ```text
  Submission: {
    id: string
    assignmentId: string
    studentId: string
    studentName: string
    attachment: {
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }
    submittedAt: string
    score: number | null
    feedback: string | null
    gradedAt: string | null
  } | null
  ```

- **Used by:** `studentSubmission.load` (store only).

## Submit an assignment

- **Method:** `PUT`
- **Purpose:** Record one file from an approved student. Late submissions require an assignment that allows them.
- **Tables involved:** `Submission`, `Assignment`, `Enrollment`, `User`, `Attachment`
- **Input:** `{ assignmentId: string, attachment: File }`
- **Output:**

  ```text
  Submission: {
    id: string
    assignmentId: string
    studentId: string
    studentName: string
    attachment: {
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }
    submittedAt: string
    score: null
    feedback: null
    gradedAt: null
  }
  ```

- **Used by:** `studentSubmission.add` (store only).

## Withdraw a submission

- **Method:** `DELETE`
- **Purpose:** Remove a student’s submission. Withdrawal after the deadline requires an assignment that allows late submissions.
- **Tables involved:** `Submission`, `Assignment`, `Attachment`
- **Input:** `{ submissionId: string }`
- **Output:** `void`
- **Used by:** `studentSubmission.delete` (store only).

## List submissions for grading

- **Method:** `GET`
- **Purpose:** Show the course teacher an assignment and its student submissions.
- **Tables involved:** `Assignment`, `Course`, `AssignmentAttachment`, `Attachment`, `Submission`, `User`
- **Input:** `{ courseId: string, assignmentId: string }`
- **Output:**

  ```text
  {
    assignment: {
      id: string
      courseId: string
      courseName: string
      name: string
      description: string
      createdAt: string
      dueDate: string
      allowLate: boolean
      files: Array<{
        id: string
        storageKey: string
        name: string
        uploadedAt: string
        mimeType: string
        sizeBytes: number
      }>
    }
    submissions: Array<{
      id: string
      assignmentId: string
      studentId: string
      studentName: string
      attachment: {
        id: string
        storageKey: string
        name: string
        uploadedAt: string
        mimeType: string
        sizeBytes: number
      }
      submittedAt: string
      score: number | null
      feedback: string | null
      gradedAt: string | null
    }>
  }
  ```

- **Used by:** Teacher’s assignment submissions page.

## Grade a submission

- **Method:** `PATCH`
- **Purpose:** Let the course teacher record or revise a score and feedback.
- **Tables involved:** `Submission`, `Assignment`, `Course`, `User`, `Attachment`
- **Input:** `{ courseId: string, assignmentId: string, submissionId: string, score: number, feedback: string | null }`
- **Output:**

  ```text
  Submission: {
    id: string
    assignmentId: string
    studentId: string
    studentName: string
    attachment: {
      id: string
      storageKey: string
      name: string
      uploadedAt: string
      mimeType: string
      sizeBytes: number
    }
    submittedAt: string
    score: number
    feedback: string | null
    gradedAt: string
  }
  ```

- **Used by:** Grade and Edit grade actions on the assignment submissions page.

## List discussion posts

- **Method:** `GET`
- **Purpose:** Show top-level posts and their replies for one course.
- **Tables involved:** `DiscussionPost`, `User`
- **Input:** `{ courseId: string }`
- **Output:**

  ```text
  Array<{
    id: string
    courseId: string
    userId: string
    userName: string
    parentPostId: string | null
    body: string
    postedAt: string
  }>
  ```

- **Used by:** Course forum.

## Create a discussion post

- **Method:** `POST`
- **Purpose:** Let the course teacher or an approved student post. Replies reference a post in the same course. A top-level post has a null `parentPostId`.
- **Tables involved:** `DiscussionPost`, `Course`, `Enrollment`, `User`
- **Input:** `{ courseId: string, body: string, parentPostId: string | null }`
- **Output:** `DiscussionPost: { id: string, courseId: string, userId: string, userName: string, parentPostId: string | null, body: string, postedAt: string }`
- **Used by:** Forum post and reply forms, and the Post discussion dialog.

## Delete a discussion post

- **Method:** `DELETE`
- **Purpose:** Remove a post that has no replies.
- **Tables involved:** `DiscussionPost`
- **Input:** `{ postId: string }`
- **Output:** `void`
- **Used by:** `courseDiscussion.delete` (store only).

## List notifications

- **Method:** `GET`
- **Purpose:** Load notifications for the signed-in recipient.
- **Tables involved:** `Notification`
- **Input:** None
- **Output:**

  ```text
  Array<{
    id: string
    recipientId: string
    title: string
    body: string
    sentAt: string
  }>
  ```

- **Used by:** `userNotifications.load` (store only).

## Delete a notification

- **Method:** `DELETE`
- **Purpose:** Dismiss a notification.
- **Tables involved:** `Notification`
- **Input:** `{ notificationId: string }`
- **Output:** `void`
- **Used by:** `userNotifications.delete` (store only).

## Get the current user

- **Method:** `GET`
- **Purpose:** Supply the identity and role used on signed-in pages.
- **Tables involved:** `User`
- **Input:** None
- **Output:** `User: { id: string, name: string, email: string, role: "teacher" | "student", bio: string | null, avatarUrl: string | null }`
- **Used by:** Route middleware and signed-in pages, currently supplied by a fixture.

## Register an account

- **Method:** `POST`
- **Purpose:** Create an account with a unique email and a student or teacher role.
- **Tables involved:** `User`
- **Input:** `{ email: string, password: string, role: "student" | "teacher" }`
- **Output:**

  ```text
  User: {
    id: string
    name: string
    email: string
    bio: string | null
    avatarUrl: string | null
    role: "student" | "teacher"
  }
  ```

- **Used by:** Registration form (placeholder; currently collects email and password only).

## Sign in with email

- **Method:** `POST`
- **Purpose:** Identify the user signing in with an existing account.
- **Tables involved:** `User`
- **Input:** `{ email: string, password: string }`
- **Output:**

  ```text
  User: {
    id: string
    name: string
    email: string
    bio: string | null
    avatarUrl: string | null
    role: "student" | "teacher"
  }
  ```

- **Used by:** Login form (placeholder).
