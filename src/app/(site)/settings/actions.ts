"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fieldErrors, profileSchema } from "@/lib/validation";
import type { FormState } from "@/components/form";

export async function saveProfileAction(_prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser("/settings");
  const raw = { name: String(formData.get("name") ?? ""), headline: String(formData.get("headline") ?? ""), bio: String(formData.get("bio") ?? "") };
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  await db.user.update({
    where: { id: user.id },
    data: { name: parsed.data.name, headline: parsed.data.headline || null, bio: parsed.data.bio || null },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved. Certificates already issued keep the name they were issued with.", values: raw };
}
