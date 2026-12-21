## Task scope

Make only the changes needed for the requested task. If you notice unrelated cleanup, briefly tell the user what you found and where. Leave it untouched unless the user asks you to address it.

## Frontend and backend changes

Work on one side at a time. If a task requires changes to both frontend and backend code, explain why and ask the user to confirm the scope and order before editing both sides. Make and verify each change separately. If the need to change the other side emerges during a fix, pause and get confirmation before switching.

## Development documentation

Use [docs/dev/](docs/dev/) as the primary development reference. Before making changes, read the relevant files and their conventions.

Limit documentation audits and updates to `docs/dev/` by default. Ignore other project documentation, including ADRs and `README.md`, unless the user explicitly asks to include it.

- [General conventions](docs/dev/conventions/general.md) for refactoring, naming, utilities, and what belongs in `shared/`.
- [App conventions](docs/dev/conventions/app.md) for components, pages, stores, composables, and user feedback.
- [Components](docs/dev/app/components.md) for Vue props, slots, and events.
- [Stores](docs/dev/app/stores.md) for Pinia state, getters, and actions.
- [Server conventions](docs/dev/conventions/server.md) for API handler and service responsibilities.
- [HTTP API](docs/dev/server/api.md) for routes, access rules, inputs, and outputs.
- [Database schema](docs/dev/database/schema.md) for tables, keys, and constraints.

Check the references against the implementation in `src/web/`. When a change adds, modifies, or removes a documented interface or table, update the affected entries in the same task using the template at the top of each file.
