Vible’s components use the `V` prefix. They handle presentation and local UI state. When a user action changes application data, the component must emit an event with the relevant data. The parent component or page handles the event and calls the store.

# API

`Default` means the component declares no custom slots or events in that category.

## VLoginForm

- **Props:** `loading?: boolean`, `errorMessage?: string`
- **Slots:** Default
- **Emits:** `submit` with `{ email: string, password: string }`, or `googleSignIn` with no payload.

## VRegisterForm

- **Props:** `loading?: boolean`, `errorMessage?: string`
- **Slots:** Default
- **Emits:** `submit` with `{ email: string, password: string, role: "student" | "teacher" }`, or `googleSignUp` with no payload.

## VHeader

- **Props:** `title: string`, `signedIn?: boolean`
- **Slots:** Default
- **Emits:** `sign-out` with no payload.

## VJoinCourseModal

- **Props:** `status: DialogStatus`
- **Emits:** `submit` with the invite code, or `close` with no payload.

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

- **Props:** `kind: "content" | "assignment"`, `item: Content | Assignment`, `open: boolean`, `status: { saving: boolean, errorMessage: string }`.
- **Slots:** Default
- **Emits:** `update:open` with a boolean, `update` with `{ name: string }` or `{ description: string }`, `removeAttachments` with file IDs, and `delete` with no payload.

## VAddCourseModal

- **Props:** `status: { saving: boolean, errorMessage: string }`
- **Slots:** Default
- **Emits:** `submit` with `{ name: string, description: string }`, or `close` with no payload.

## VRenameCourseModal

- **Props:** `name: string`, `status: { saving: boolean, errorMessage: string }`.
- **Slots:** Default
- **Emits:** `submit` with the new name, or `close` with no payload.

## VDeleteCoursesModal

- **Props:** `courses: Array<{ id: string, name: string }>`, `status: { saving: boolean, errorMessage: string }`.
- **Slots:** Default
- **Emits:** `confirm` with the remaining course IDs, or `close` with no payload.

## VPostDiscussionModal

- **Props:** `status: { saving: boolean, errorMessage: string }`
- **Slots:** Default
- **Emits:** `submit` with the discussion text, or `close` with no payload.
