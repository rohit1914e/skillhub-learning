import { z } from "zod";
import { completeVideoUpload } from "@/lib/teaching";
import { apiError, apiUser, handleError, json, readJson } from "@/lib/api";

const schema = z.object({ key: z.string().min(10).max(300) });

/** After the browser's PUT succeeds: verify the object in storage and attach it to the lesson. */
export async function POST(request: Request, ctx: RouteContext<"/api/teach/lessons/[id]/upload/complete">) {
  const user = await apiUser();
  if (!user) return apiError("Sign in first.", 401);
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return apiError("Invalid request", 400);
  const { id } = await ctx.params;
  try {
    const video = await completeVideoUpload(user.id, id, parsed.data.key);
    return json({ status: video.status, durationSeconds: video.durationSeconds, sizeBytes: video.sizeBytes });
  } catch (error) {
    return handleError(error);
  }
}
