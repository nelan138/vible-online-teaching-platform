# Development data

Pinia loads data from the [Nitro API](../backend-api.md). Follow the [root setup guide](../../../README.md#local-development) to start PostgreSQL and its Neon HTTP proxy, apply migrations and register accounts in the app.

- **Interactive testing** uses registered accounts and files uploaded through the application. Nuxt emulates R2 locally.
- **Sample rows** are optional. From `src/web/`, `pnpm db:seed` runs [scripts/seed.ts](../../../src/web/scripts/seed.ts) against `DATABASE_URL`. It truncates all application tables before inserting examples. Use only a disposable database. The sample password hashes cannot be used to sign in, and sample attachment rows have no corresponding R2 objects.
- **Database tests** use `vible_test`. The constraint and cleanup tests run sequentially because each resets the tables. For a custom test stack set `TEST_ADMIN_URL` for database creation, `TEST_DIRECT_DATABASE_URL` for PostgreSQL and `TEST_DATABASE_URL` for the Neon HTTP client. Both clients must reach the same disposable database.
- **HTTP tests** create accounts, course data and files on the running server. Use `E2E_BASE_URL` to target a different local origin. Run them separately from any job that resets that database.
