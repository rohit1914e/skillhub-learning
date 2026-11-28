import { inject } from "vitest";
import { siblingDatabaseUrl } from "./db-url";

// Tests always use the dedicated test database, never the dev database.
process.env.DATABASE_URL = siblingDatabaseUrl("TEST_DATABASE_URL", "_test");

// And the emulator started by global-setup, never the dev bucket.
process.env.S3_ENDPOINT = inject("s3Endpoint");
process.env.S3_PUBLIC_ENDPOINT = "";
process.env.S3_BUCKET = "skillhub-test";
process.env.S3_ACCESS_KEY_ID = "test-key";
process.env.S3_SECRET_ACCESS_KEY = "test-secret";
process.env.S3_REGION = "us-east-1";
process.env.S3_FORCE_PATH_STYLE = "true";
