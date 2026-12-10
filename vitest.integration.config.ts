import path from "path";
import { defineConfig } from "vitest/config";

/**
 * DB-backed tests. Run against a local MongoDB only:
 *   MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:integration
 * The setup file refuses any non-local host and uses a throwaway database.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["./tests/integration/setup.ts"],
    globals: false,
    restoreMocks: true,
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
