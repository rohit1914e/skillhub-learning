import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: emailSchema,
  password: z.string().min(10, "Use at least 10 characters").max(128),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(128),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  headline: z.string().trim().max(120).optional().default(""),
  bio: z.string().trim().max(1500).optional().default(""),
});

export const instructorSchema = z.object({
  headline: z.string().trim().min(4, "Say in a few words what you teach").max(120),
  bio: z.string().trim().max(1500).optional().default(""),
});

export const CATEGORIES = ["Programming", "Data & AI", "Design", "Mathematics", "Business", "Language", "Other"] as const;
export const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export const LEVEL_LABEL: Record<(typeof LEVELS)[number], string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};
export const COVER_HUES = 6;

export const courseSchema = z.object({
  title: z.string().trim().min(4, "Use at least 4 characters").max(100),
  subtitle: z.string().trim().min(8, "Add a one-line summary").max(160),
  description: z.string().trim().max(6000).optional().default(""),
  category: z.enum(CATEGORIES, { message: "Choose a category" }),
  level: z.enum(LEVELS, { message: "Choose a level" }),
  coverHue: z.coerce.number().int().min(0).max(COVER_HUES - 1).default(0),
});

export const titleSchema = z.string().trim().min(2, "Enter a title").max(120);

export const lessonSettingsSchema = z.object({
  title: titleSchema,
  body: z.string().max(40_000).optional().default(""),
  isRequired: z.coerce.boolean().optional().default(false),
});

export const quizSettingsSchema = z.object({
  passPercent: z.coerce.number({ message: "Enter a pass mark" }).int().min(1, "At least 1%").max(100, "At most 100%"),
  maxAttempts: z
    .union([z.literal(""), z.coerce.number().int().min(1, "At least 1 attempt").max(50)])
    .transform((v) => (v === "" ? null : v)),
});

export const questionSchema = z
  .object({
    prompt: z.string().trim().min(3, "Write the question").max(1000),
    kind: z.enum(["SINGLE", "MULTIPLE"]),
    explanation: z.string().trim().max(2000).optional().default(""),
    options: z
      .array(z.object({ text: z.string().trim().min(1, "Options can't be empty").max(300), isCorrect: z.boolean() }))
      .min(2, "Add at least two options")
      .max(8, "Use at most eight options"),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.isCorrect).length;
    if (correct === 0) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark the correct answer" });
    if (q.kind === "SINGLE" && correct > 1)
      ctx.addIssue({ code: "custom", path: ["options"], message: "A single-choice question has exactly one correct answer" });
  });

/** What a student submits: question id -> chosen option ids. Nothing else is read. */
export const quizSubmissionSchema = z.object({
  answers: z.record(z.string().min(1).max(40), z.array(z.string().min(1).max(40)).max(8)),
});

export const heartbeatSchema = z.object({
  /** Video only: the contiguous range played since the last heartbeat, in seconds. */
  from: z.number().min(0).max(86_400).optional(),
  to: z.number().min(0).max(86_400).optional(),
  /** The student is actively on the lesson (video playing or the reading visible). */
  active: z.boolean(),
});

export const VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

export const uploadRequestSchema = z.object({
  contentType: z.enum(VIDEO_TYPES, { message: "Upload an MP4 or WebM video" }),
  sizeBytes: z.number().int().min(1).max(MAX_VIDEO_BYTES, "Videos can be up to 500 MB"),
  durationSeconds: z.number().min(1, "The video must be at least a second long").max(6 * 3600, "Videos can be up to 6 hours"),
});

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, "Choose a rating").max(5),
  body: z.string().trim().min(10, "Write at least a sentence").max(2000),
});

export const noteSchema = z.object({
  body: z.string().trim().min(1, "Write something first").max(2000),
  positionSeconds: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(86_400)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** URL-friendly slug from a title, e.g. "Intro to SQL!" -> "intro-to-sql". */
export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "course"
  );
}
