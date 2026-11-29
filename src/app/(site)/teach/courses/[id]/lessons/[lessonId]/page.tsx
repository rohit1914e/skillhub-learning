import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireOwnCourse } from "@/lib/auth";
import { KIND_LABEL } from "@/components/path-rail";
import { formatBytes, formatDuration } from "@/lib/format";
import { LessonSettingsForm, QuizSettingsForm } from "./lesson-forms";
import { VideoUploader } from "./video-uploader";
import { QuestionEditor } from "./question-editor";

export const metadata: Metadata = { title: "Edit lesson" };

export default async function LessonEditorPage({ params }: PageProps<"/teach/courses/[id]/lessons/[lessonId]">) {
  const { id, lessonId } = await params;
  const { course } = await requireOwnCourse(id);
  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, courseId: course.id },
    include: { video: true, questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } } },
  });
  if (!lesson) notFound();
  const attempts = lesson.type === "QUIZ" ? await db.quizAttempt.count({ where: { lessonId: lesson.id } }) : 0;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/teach" className="hover:underline">
          Teach
        </Link>{" "}
        /{" "}
        <Link href={`/teach/courses/${course.id}`} className="hover:underline">
          {course.title}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{lesson.title}</h1>
      <p className="mt-1 text-muted-foreground">{KIND_LABEL[lesson.type]} lesson</p>

      {lesson.type === "VIDEO" && (
        <section aria-labelledby="video-heading" className="mt-8 rounded-xl border border-border bg-card p-6">
          <h2 id="video-heading" className="text-xl font-semibold">
            Video
          </h2>
          {lesson.video?.status === "READY" ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Current video: {formatDuration(lesson.video.durationSeconds)}, {formatBytes(lesson.video.sizeBytes)}, {lesson.video.contentType === "video/webm" ? "WebM" : "MP4"}.{" "}
              <Link href={`/learn/${course.slug}/${lesson.id}`} className="text-rose hover:underline">
                Preview it in the player
              </Link>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">No video yet. Students can&apos;t open this lesson&apos;s video until one is uploaded.</p>
          )}
          <VideoUploader lessonId={lesson.id} hasVideo={lesson.video?.status === "READY"} />
        </section>
      )}

      <section aria-labelledby="settings-heading" className="mt-8 rounded-xl border border-border bg-card p-6">
        <h2 id="settings-heading" className="text-xl font-semibold">
          {lesson.type === "TEXT" ? "Reading" : lesson.type === "QUIZ" ? "Quiz instructions" : "Title and notes"}
        </h2>
        <LessonSettingsForm courseId={course.id} lessonId={lesson.id} type={lesson.type} initial={{ title: lesson.title, body: lesson.body, isRequired: lesson.isRequired }} />
      </section>

      {lesson.type === "QUIZ" && (
        <>
          <section aria-labelledby="quiz-settings-heading" className="mt-8 rounded-xl border border-border bg-card p-6">
            <h2 id="quiz-settings-heading" className="text-xl font-semibold">
              Passing
            </h2>
            <QuizSettingsForm courseId={course.id} lessonId={lesson.id} initial={{ passPercent: String(lesson.passPercent ?? 70), maxAttempts: lesson.maxAttempts === null ? "" : String(lesson.maxAttempts) }} />
          </section>
          <section aria-labelledby="questions-heading" className="mt-8">
            <h2 id="questions-heading" className="text-xl font-semibold">
              Questions
            </h2>
            {attempts > 0 && (
              <p className="mt-2 rounded-lg border border-amber/30 bg-amber/10 px-4 py-2 text-sm text-amber">
                Students have made {attempts} {attempts === 1 ? "attempt" : "attempts"} at this quiz. Editing questions changes the quiz for future attempts; past scores stay as they were.
              </p>
            )}
            <QuestionEditor
              courseId={course.id}
              lessonId={lesson.id}
              questions={lesson.questions.map((q) => ({
                id: q.id,
                prompt: q.prompt,
                kind: q.kind,
                explanation: q.explanation,
                options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
              }))}
            />
          </section>
        </>
      )}
    </main>
  );
}
