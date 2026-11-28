// Local S3-compatible object storage for development and tests (the npm package
// s3-test-server; no binaries). It verifies SigV4 signatures and presigned-URL
// expiry like real S3, keeps buckets private, and honours the bucket CORS rules.
//
//   npm run s3:dev                    -> http://localhost:4579, data kept in .s3-data/
//   S3_EMULATOR_RESET=1 node scripts/s3-emulator.mjs   -> starts empty (used by e2e)
import "dotenv/config";
import S3TestServer from "s3-test-server";

const endpoint = new URL(process.env.S3_ENDPOINT ?? "http://localhost:4579");
const appUrl = process.env.APP_URL ?? "http://localhost:3140";
const bucket = process.env.S3_BUCKET ?? "skillhub-media";
const reset = process.env.S3_EMULATOR_RESET === "1";

// Browsers upload straight to storage with presigned PUTs and play videos with
// presigned GETs, so the bucket must allow the app's origin.
const cors = `<CORSConfiguration><CORSRule>
  <AllowedOrigin>${new URL(appUrl).origin}</AllowedOrigin>
  <AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedMethod>PUT</AllowedMethod>
  <AllowedHeader>*</AllowedHeader>
  <ExposeHeader>ETag</ExposeHeader><ExposeHeader>Content-Range</ExposeHeader><ExposeHeader>Accept-Ranges</ExposeHeader>
  <MaxAgeSeconds>600</MaxAgeSeconds>
</CORSRule></CORSConfiguration>`;

const server = new S3TestServer({
  address: endpoint.hostname,
  port: Number(endpoint.port || 4579),
  directory: process.env.S3_EMULATOR_DIR ?? (reset ? undefined : ".s3-data"),
  resetOnStart: reset,
  silent: process.env.S3_EMULATOR_VERBOSE !== "1",
  accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "skillhub-local",
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "skillhub-local-secret",
  configureBuckets: [{ name: bucket, configs: [cors] }],
});

const address = await server.run();
console.log(`[s3] emulator listening on ${address.endpoint ?? server.endpoint}, bucket "${bucket}", CORS origin ${new URL(appUrl).origin}`);

const stop = async () => {
  await server.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
