import { requestVideoUpload } from "@/lib/teaching";
import { apiError, apiUser, handleError, json, readJson } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { uploadRequestSchema } from "@/lib/validation";

/** Instructor asks to upload a video: returns a presigned PUT bound to the file's type and size. */
export async function POST(request: Request, ctx: RouteContext<"/api/teach/lessons/[id]/upload">) {
  const user = await apiUser();
  if (!user) return apiError("Sign in first.", 401);
  const parsed = uploadRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(parsed.error.issues[0]?.message ?? "Invalid upload", 400);
  if (!(await rateLimit(`upload:${user.id}`, 40, 3600))) return apiError("Too many uploads in the last hour.", 429);
  const { id } = await ctx.params;
  try {
    return json(await requestVideoUpload(user.id, id, parsed.data));
  } catch (error) {
    return handleError(error);
  }
}
