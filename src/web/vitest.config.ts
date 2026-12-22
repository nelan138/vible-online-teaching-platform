import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "#shared": fileURLToPath(new URL("./shared", import.meta.url)) } },
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      // PA4 §2.4 calls for statement and decision coverage of these checks.
      include: [
        "server/services/{access,attachments,submissions}.ts",
        "server/utils/{session,upload,upload-event}.ts",
        "shared/upload.ts",
      ],
    },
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
          // These suites truncate the same disposable database.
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
