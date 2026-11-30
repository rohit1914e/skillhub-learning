import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profile and settings" };

export default async function SettingsPage() {
  const current = await requireUser("/settings");
  const user = await db.user.findUniqueOrThrow({ where: { id: current.id } });
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">Profile and settings</h1>
      <p className="mt-2 text-muted-foreground">
        Signed in as {user.email}. Member since {formatDate(user.createdAt)}.
      </p>
      <div className="mt-8 rounded-xl border border-border bg-card p-6">
        <ProfileForm initial={{ name: user.name, headline: user.headline ?? "", bio: user.bio ?? "" }} instructor={user.instructorSince !== null} />
      </div>
      {!user.instructorSince && (
        <p className="mt-6 text-sm text-muted-foreground">
          Want to teach?{" "}
          <Link href="/teach/start" className="text-rose hover:underline">
            Create an instructor profile
          </Link>
          .
        </p>
      )}
    </main>
  );
}
