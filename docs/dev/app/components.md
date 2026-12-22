# Components

## Documentation conventions

Copy this template under **Reference** for each Vue component. Use its Nuxt name with the `V` prefix and link to its Vue file. Follow the [component conventions](../conventions/app.md#components) for local state and data changes.

List props with their TypeScript types. Mark optional props with `?`. Name the unnamed slot `default`. For each event, give its payload and trigger. Use `None` for empty fields. `DialogStatus` means `{ saving: boolean, errorMessage: string }`.

```md
### VComponentName

Brief purpose.

- **Props:** `propName: Type`, `optionalProp?: Type`
- **Slots:** `slotName` — purpose
- **Emits:** `eventName(payload: Type)` — trigger
- **Source:** [VComponentName](../../../src/web/app/components/V/ComponentName.vue)
```

## Reference

### VLoginForm

Collects email and password for sign-in.

- **Props:** `loading?: boolean`, `errorMessage?: string`
- **Slots:** None
- **Emits:** `submit(credentials: { email: string, password: string })` — form submission. `googleSignIn()` — Google button click.
- **Source:** [VLoginForm](../../../src/web/app/components/V/LoginForm.vue)

### VRegisterForm

Collects credentials, an optional display name of up to 100 characters, and an account role for registration. A blank name uses the part of the email before `@`.

- **Props:** `loading?: boolean`, `errorMessage?: string`
- **Slots:** None
- **Emits:** `submit(credentials: { email: string, password: string, role: "student" | "teacher", name?: string })` — form submission with a trimmed name when supplied. `googleSignUp()` — Google button click.
- **Source:** [VRegisterForm](../../../src/web/app/components/V/RegisterForm.vue)

### VHeader

Displays site navigation and account controls.

- **Props:** `title: string`, `signedIn?: boolean`
- **Slots:** None
- **Emits:** `sign-out()` — Sign out button click.
- **Source:** [VHeader](../../../src/web/app/components/V/Header.vue)

### VFooter

Displays license information, community labels, and icons.

- **Props:** None
- **Slots:** None
- **Emits:** None
- **Source:** [VFooter](../../../src/web/app/components/V/Footer.vue)

### VPageHero

Displays the full-width page banner.

- **Props:** None
- **Slots:** None
- **Emits:** None
- **Source:** [VPageHero](../../../src/web/app/components/V/PageHero.vue)

### VDropdownMenu

Displays a floating menu and forwards open state to the underlying dropdown.

- **Props:** `open?: boolean` via `v-model:open`
- **Slots:** `default` — menu actions.
- **Emits:** `update:open(open: boolean)` — the dropdown opens or closes.
- **Source:** [VDropdownMenu](../../../src/web/app/components/V/DropdownMenu.vue)

### VCourseCard

Displays course details. Omit `to` for a pending or rejected enrollment to keep the title unlinked.

- **Props:** `title: string`, `to?: string`, `author: { name: string, to?: string }`, `description?: string`, `badge?: BadgeProps`, `image?: string`
- **Slots:** `footer` — extra course information or actions.
- **Emits:** None
- **Source:** [VCourseCard](../../../src/web/app/components/V/CourseCard.vue)

### VContentCard

Groups material or assignment details in a collapsible card.

- **Props:** `title: string`, `description?: string`
- **Slots:** `header-actions` — controls beside the title. `default` — card body. `footer` — content below the body.
- **Emits:** None
- **Source:** [VContentCard](../../../src/web/app/components/V/ContentCard.vue)

### VFile

Displays the file name and an icon based on its MIME type.

- **Props:** `file: Attachment`, `downloading?: boolean`
- **Slots:** None
- **Emits:** `download(file: Attachment)` — request the file when its name is clicked.
- **Source:** [VFile](../../../src/web/app/components/V/File.vue)

### VCourseItemModal

Collects a new material or assignment, or files to append to an existing item. The deadline uses the teacher’s local time.

- **Props:** `kind: "content" | "assignment"`, `attachOnly: boolean`, `status: DialogStatus`
- **Slots:** None
- **Emits:** `submit(data: { name: string, description: string, dueDate: string, allowLate: boolean, files: File[] })` — publish or attach files. Only `files` is used in attachment mode. `close()` — Cancel.
- **Source:** [VCourseItemModal](../../../src/web/app/components/V/CourseItemModal.vue)

### VCardActions

Lets the teacher edit a card, detach files, or delete the item.

- **Props:** `kind: "content" | "assignment"`, `item: Content | Assignment`, `open: boolean`, `status: DialogStatus`
- **Slots:** None
- **Emits:** `update:open(open: boolean)` — dialog visibility changes. `update(changes: { name: string } | { description: string })` — save an edit. `updateLate(allowLate: boolean)` — save the late submission setting for an assignment. `removeAttachments(fileIds: string[])` — confirm file removal. `delete()` — confirm deletion.
- **Source:** [VCardActions](../../../src/web/app/components/V/CardActions.vue)

### VAddCourseModal

Collects a course name and description.

- **Props:** `status: DialogStatus`
- **Slots:** None
- **Emits:** `submit(course: { name: string, description: string })` — submit the trimmed fields. `close()` — Cancel.
- **Source:** [VAddCourseModal](../../../src/web/app/components/V/AddCourseModal.vue)

### VJoinCourseModal

Collects a course invite code. Links to `/user/courses?invite=<code>` prefill the form for students after sign-in. The student confirms before sending a request for teacher approval.

- **Props:** `status: DialogStatus`, `initialCode?: string`
- **Slots:** None
- **Emits:** `submit(inviteCode: string)` — submit the trimmed code. `close()` — Cancel.
- **Source:** [VJoinCourseModal](../../../src/web/app/components/V/JoinCourseModal.vue)

### VRenameCourseModal

Edits an existing course name.

- **Props:** `name: string`, `status: DialogStatus`
- **Slots:** None
- **Emits:** `submit(name: string)` — save the trimmed name. `close()` — Cancel.
- **Source:** [VRenameCourseModal](../../../src/web/app/components/V/RenameCourseModal.vue)

### VDeleteCoursesModal

Lists the courses selected for deletion.

- **Props:** `courses: Pick<Course, "id" | "name">[]`, `status: DialogStatus`
- **Slots:** None
- **Emits:** `confirm(courseIds: string[])` — confirm deletion of all listed courses. `close()` — Cancel.
- **Source:** [VDeleteCoursesModal](../../../src/web/app/components/V/DeleteCoursesModal.vue)

### VPostDiscussionModal

Collects the text of a new discussion post.

- **Props:** `status: DialogStatus`
- **Slots:** None
- **Emits:** `submit(body: string)` — submit the trimmed text. `close()` — Cancel.
- **Source:** [VPostDiscussionModal](../../../src/web/app/components/V/PostDiscussionModal.vue)
