import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { LearningError } from "@/lib/learning";

const NO_STORE = { "Cache-Control": "no-store" };

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function apiError(message: string, status: number) {
  return json({ error: message }, status);
}

/** Session check for route handlers: 401 JSON instead of a redirect. */
export async function apiUser() {
  return getCurrentUser();
}

/** Maps domain errors to responses; anything unexpected is rethrown and logged by Next. */
export function handleError(error: unknown) {
  if (error instanceof LearningError) return apiError(error.message, error.status);
  throw error;
}

export async function readJson(request: Request): Promise<unknown> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}
