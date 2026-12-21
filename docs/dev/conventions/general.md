# General conventions

## Refactoring

Refactor only what the current task requires. If you spot unrelated cleanup, report it to the user and leave the code unchanged. This applies even within a file you are already editing.

## Naming

Use these conventions for new files and routes. Keep framework-specific filenames and suffixes.

| Category | Convention | Example |
| --- | --- | --- |
| Vue components | PascalCase filenames under `components/V/` | `CourseCard.vue` → `VCourseCard` |
| TypeScript files, including stores, types, and utilities | camelCase | `courseAssignments.ts`, `discussionPost.ts`, `apiClient.ts` |
| Composables | camelCase starting with `use` | `useDialogSubmit.ts` |
| Static page and API route segments | Lowercase with hyphens between words | `/user/dashboard`, `/course-settings` |
| Dynamic route parameters | camelCase inside brackets | `[courseId]` |
| API handlers | Route filename followed by the lowercase HTTP method and `.ts` | `login.post.ts`, `[studentId].patch.ts` |

## Utilities

Keep single-use logic where it is used. Extract a utility only when another caller needs the same logic or the logic makes the surrounding code hard to follow.

Leave existing utilities alone unless the current task requires a change. Do not extract helpers for hypothetical reuse.

## Shared code

Reserve `src/web/shared/` for types, schemas, constants, and utilities used by both the frontend and backend. Keep frontend-only code in `src/web/app/` and backend-only code in `src/web/server/`.

For example, `shared/schemas.ts` defines `LoginInput` once for both `app/composables/useAuth.ts` and `server/services/auth.ts`.
