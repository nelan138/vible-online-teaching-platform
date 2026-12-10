Vible’s components use the `V` prefix. The login and registration forms emit events for the page to handle. The course modals and card actions call their stores directly.

# API

`Default` means the component declares no custom slots or events in that category.

## VLoginForm

- **Props:** None
- **Slots:** Default
- **Emits:** `submit` with `{ email: string, password: string }`, or `googleSignIn` with no payload.

## VRegisterForm

- **Props:** None
- **Slots:** Default
- **Emits:** `submit` with `{ email: string, password: string }`, or `googleSignUp` with no payload.

## VHeader

- **Props:** `title: string`
- **Slots:** Default
- **Emits:** `switch-user` with no payload.

## VFooter

- **Props:** None
- **Slots:** Default
- **Emits:** Default

## VPageHero

- **Props:** None
- **Slots:** Default
- **Emits:** Default

## VDropdownMenu

- **Props:** `open?: boolean` via `v-model:open` on the underlying dropdown.
- **Slots:** `default` for menu actions.
- **Emits:** `update:open` with a boolean from the underlying dropdown.

## VCourseCard

- **Props:** `title: string`, `to: string`, `author: { name: string, to?: string }`, `description?: string`, `badge?: BadgeProps` (Nuxt UI), `image?: string`.
- **Slots:** `footer`
- **Emits:** Default

## VContentCard

- **Props:** `title: string`, `description?: string`.
- **Slots:** `header-actions`, `default` for the card body, and `footer`.
- **Emits:** Default

## VFile

- **Props:** `file: Attachment`
- **Slots:** Default
- **Emits:** Default

## VCardActions

- **Props:** `kind: "content" | "assignment"` and the corresponding `item: Content | Assignment`.
- **Slots:** Default
- **Emits:** Default

## VAddCourseModal

- **Props:** `teacherId: string`
- **Slots:** Default
- **Emits:** `close` with no payload.

## VRenameCourseModal

- **Props:** `courseId: string`, `name: string`.
- **Slots:** Default
- **Emits:** `close` with no payload.

## VDeleteCoursesModal

- **Props:** `courses: Array<{ id: string, name: string }>`
- **Slots:** Default
- **Emits:** `close` with no payload.

## VPostDiscussionModal

- **Props:** `courseId: string`, `userId: string`.
- **Slots:** Default
- **Emits:** `close` with no payload.
