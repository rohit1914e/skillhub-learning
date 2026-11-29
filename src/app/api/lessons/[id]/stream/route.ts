import { findLessonAccess } from "@/lib/learning";
import { apiError, apiUser, json } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { presignStream, STREAM_URL_SECONDS } from "@/lib/storage";

/**
 * A short-lived playback URL for a lesson's video, for enrolled students and the
 * course's instructor only. Anyone else gets the same 404 as a missing lesson.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/lessons/[id]/stream">) {
  const user = await apiUser();
  if (!user) return apiError("Sign in to watch this lesson.", 401);
  const { id } = await ctx.params;
  const access = await findLessonAccess(user.id, id);
  if (!access || access.lesson.type !== "VIDEO") return apiError("Lesson not found", 404);
  const video = access.lesson.video;
  if (!video || video.status !== "READY") return apiError("This lesson has no video yet.", 409);
  if (!(await rateLimit(`stream:${user.id}`, 120, 600))) return apiError("Too many playback requests. Wait a few minutes.", 429);
  const url = await presignStream(video.objectKey, video.contentType);
  return json({ url, expiresAt: new Date(Date.now() + STREAM_URL_SECONDS * 1000).toISOString(), durationSeconds: video.durationSeconds });
}
