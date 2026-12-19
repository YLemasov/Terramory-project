import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // `server-only` throws outside React Server Components; tests run in plain Node.
      "server-only": path.resolve(import.meta.dirname, "tests/support/empty.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
    env: {
      DATABASE_URL: "file:./data/test.db",
      UPLOAD_DIR: "./data/test-uploads",
      GEOAPIFY_API_KEY: "",
      // No live network calls from tests: geocoding tests opt in with a mocked fetch.
      GEOCODING_PROVIDER: "none",
      // Same for story translation.
      DEEPL_API_KEY: "",
      TRANSLATION_PROVIDER: "none",
    },
    fileParallelism: false,
    testTimeout: 20000,
  },
});
