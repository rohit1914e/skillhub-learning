import { recordHeartbeat } from "@/lib/learning";
import { apiError, apiUser, handleError, json, readJson } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { heartbeatSchema } from "@/lib/validation";

/** Progress heartbeat from the player. The server decides what it is worth. */
export async function POST(request: Request, ctx: RouteContext<"/api/lessons/[id]/heartbeat">) {
  const user = await apiUser();
  if (!user) return apiError("Sign in to record progress.", 401);
  const parsed = heartbeatSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError("Invalid heartbeat", 400);
  if (!(await rateLimit(`heartbeat:${user.id}`, 300, 600))) return apiError("Too many progress updates.", 429);
  const { id } = await ctx.params;
  try {
    return json(await recordHeartbeat(user.id, id, parsed.data));
  } catch (error) {
    return handleError(error);
  }
}
