import { defineConfig, devices } from "@playwright/test";
import { siblingDatabaseUrl } from "./tests/db-url";

const PORT = 3240;
const S3_PORT = 4580;
const DATABASE_URL = siblingDatabaseUrl("E2E_DATABASE_URL", "_e2e");
const s3 = {
  S3_ENDPOINT: `http://localhost:${S3_PORT}`,
  S3_REGION: "us-east-1",
  S3_BUCKET: "skillhub-e2e",
  S3_ACCESS_KEY_ID: "skillhub-e2e",
  S3_SECRET_ACCESS_KEY: "skillhub-e2e-secret",
  S3_FORCE_PATH_STYLE: "true",
  APP_URL: `http://localhost:${PORT}`,
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // A real S3-compatible server (signatures and presigned-URL expiry enforced), empty at every start.
      // Its data folder is created by the emulator inside the OS temp dir so Playwright's own
      // test-results cleanup can never delete it mid-run.
      command: "node scripts/s3-emulator.mjs",
      url: `http://localhost:${S3_PORT}/`,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { ...s3, S3_EMULATOR_RESET: "1" },
    },
    {
      // A production build. Migrations run first because servers start before globalSetup.
      command: `npx prisma migrate deploy && npx next build && npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      timeout: 300_000,
      reuseExistingServer: false,
      env: { ...s3, DATABASE_URL, RATE_LIMIT_SCALE: "10" },
    },
  ],
});
