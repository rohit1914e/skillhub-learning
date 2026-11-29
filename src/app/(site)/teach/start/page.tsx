import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { InstructorForm } from "./instructor-form";

export const metadata: Metadata = { title: "Start teaching" };

export default async function StartTeachingPage() {
  const user = await requireUser("/teach/start");
  if (user.isInstructor) redirect("/teach");
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-semibold">Teach on SkillHub</h1>
      <p className="mt-3 text-muted-foreground">
        Your account keeps everything you&apos;re learning. Adding an instructor profile lets you build courses as well; students see your name,
        headline and bio on every course you publish.
      </p>
      <InstructorForm />
    </main>
  );
}
