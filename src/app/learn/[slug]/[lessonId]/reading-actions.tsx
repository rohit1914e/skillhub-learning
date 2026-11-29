"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { completeReadingAction } from "@/app/learn/actions";

const BEAT_MS = 15_000;

/** Counts reading time (only while the page is visible) and lets the student mark the reading done. */
export function ReadingActions({ lessonId, completed, tracking }: { lessonId: string; completed: boolean; tracking: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!tracking) return;
    const beat = (active: boolean, keepalive = false) =>
      fetch(`/api/lessons/${lessonId}/heartbeat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ active }),
        keepalive,
      }).catch(() => {});
    // The first beat only starts the server's clock.
    void beat(false);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void beat(true);
    }, BEAT_MS);
    const onVisibility = () => void beat(document.visibilityState === "hidden", true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      void beat(true, true);
    };
  }, [lessonId, tracking]);

  if (!tracking) return null;
  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-5">
      {completed ? (
        <p className="flex items-center gap-2 text-sage">
          <CheckCircle2 className="size-5" aria-hidden="true" /> You&apos;ve completed this reading.
        </p>
      ) : (
        <>
          <p className="flex-1 text-muted-foreground">Finished reading? Mark it complete to move along the path.</p>
          <Button
            size="lg"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await completeReadingAction(lessonId);
                if (!res.ok) return void toast.error(res.message ?? "That didn't work.");
                if (res.certificateCode) {
                  toast.success("Course complete. Your certificate is ready.", {
                    action: { label: "View", onClick: () => router.push(`/certificates/${res.certificateCode}`) },
                  });
                } else toast.success("Reading complete.");
                router.refresh();
              })
            }
          >
            {pending ? "Saving" : "Mark as complete"}
          </Button>
        </>
      )}
    </div>
  );
}
