import { execSync } from "node:child_process";
/* Creates/updates the test database schema and seeds it once (the seed skips if data exists). */
export default function setup() {
  const env = { ...process.env, DATABASE_URL: "file:./test.db", SEED_OWNER_EMAIL: "owner@test.local", SEED_OWNER_PASSWORD: "Test-owner-pass-1" };
  execSync("npx prisma db push --skip-generate", { env, stdio: "ignore" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "ignore" });
  execSync("npx tsx prisma/import-shop-content.ts", { env, stdio: "ignore" }); // safe to repeat
}
