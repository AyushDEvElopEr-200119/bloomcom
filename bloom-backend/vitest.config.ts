import { defineConfig } from "vitest/config";
// Tests run against a separate SQLite file (prisma/test.db) so demo data is never touched.
export default defineConfig({
  test: {
    env: { DATABASE_URL: "file:./test.db", JWT_SECRET: "test-secret-for-vitest-only-0123456789", SEED_OWNER_EMAIL: "owner@test.local", SEED_OWNER_PASSWORD: "Test-owner-pass-1", NODE_ENV: "test" },
    globalSetup: "./tests/setup.ts",
    fileParallelism: false,
    testTimeout: 30000,
  },
});
