# App conventions

## Components

Keep components focused on presentation and local UI state. When a user action changes application data, emit an event with the relevant payload. Let the parent page handle the store call. Components must not call stores directly.

For example, `VJoinCourseModal` emits `submit` with the invite code. The My Courses page calls `studentEnrollmentsStore.add(user.id, inviteCode)`.

## Pages

Use pages to coordinate components, composables, and stores. Handle component events, call store actions, and show loading, success, or error states. Keep business rules out of pages.

For example, the My Courses page passes the invite code to the store and shows the result. The server decides whether the student can enroll.

## Error handling and notifications

Stores propagate request failures to the calling page by default. A store may handle an expected failure when its action documents the resulting state. For example, [`useCourseDetailsStore`](../app/stores.md#usecoursedetailsstore) sets `course` to `null` on 403 or 404 and rethrows all other errors.

The page handles errors directly or through a composable such as `useDialogSubmit` and chooses how to present them.

- Show an inline message when the user can correct an input, such as an invalid invite code. Pass the message to the form component for display.
- Use a toast for brief feedback, such as a successful submission or a failed upload.

## Stores

Use Pinia stores to send API requests and manage shared application state. Leave UI feedback and navigation to pages.

For example, `studentEnrollmentsStore.add` sends the invite code to `POST /api/enrollments`, updates the cached enrollment list, and returns the enrollment. The page decides when to close the dialog or display an error.

## Composables

Keep single-use logic where it is used. Extract a composable only when another caller needs the same logic or the logic has grown complex enough to make the surrounding code hard to follow.

For example, keep a single dialog’s open state local. If several dialogs need the same submission and error handling, share that logic in a composable.
