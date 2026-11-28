import S3TestServer from "s3-test-server";
import type { TestProject } from "vitest/node";

/** A throwaway S3 emulator for the integration tests, on a free port, empty every run. */
export default async function setup(project: TestProject) {
  const server = new S3TestServer({
    port: 0,
    silent: true,
    resetOnStart: true,
    resetOnClose: true,
    accessKeyId: "test-key",
    secretAccessKey: "test-secret",
    configureBuckets: [{ name: "skillhub-test" }],
  });
  const { port } = await server.run();
  project.provide("s3Endpoint", `http://localhost:${port}`);
  return async () => {
    await server.close();
  };
}

declare module "vitest" {
  export interface ProvidedContext {
    s3Endpoint: string;
  }
}
