import "dotenv/config";

/**
 * Test databases default to siblings of DATABASE_URL (skillhub -> skillhub_test / skillhub_e2e),
 * so no connection string or password needs to live in the repository.
 */
export function siblingDatabaseUrl(envName: string, suffix: string): string {
  const explicit = process.env[envName];
  if (explicit) return explicit;
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error(`Set ${envName} or DATABASE_URL to run the tests.`);
  const url = new URL(base);
  const name = url.pathname.replace(/^\//, "") || "skillhub";
  url.pathname = `/${name.endsWith(suffix) ? name : name + suffix}`;
  return url.toString();
}
