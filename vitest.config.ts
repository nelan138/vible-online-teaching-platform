import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "#shared": fileURLToPath(new URL("./shared", import.meta.url)) } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["test/**/*.test.ts"],
          exclude: ["test/db/**", "**/*.e2e.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["test/db/**/*.test.ts"],
          globalSetup: ["test/db/global-setup.ts"],
          // Both suites truncate the same disposable database.
          fileParallelism: false,
        },
      },
      {
        extends: true,
        test: { name: "api", include: ["test/**/*.e2e.test.ts"] },
      },
    ],
  },
});
