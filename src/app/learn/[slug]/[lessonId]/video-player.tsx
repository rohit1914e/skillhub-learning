"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { formatClock } from "@/lib/format";

type Props = {
  lessonId: string;
  duration: number;
  resumeAt: number;
  watched: number;
  needed: number;
  completed: boolean;
  /** False for an instructor preview: plays, but reports nothing. */
  tracking: boolean;
};

type Heartbeat = { completed: boolean; justCompleted: boolean; watchedSegments: number; certificateCode: string | null };

const BEAT_MS = 10_000;

/**
 * HTML5 video streamed from object storage through a short-lived presigned URL.
 * While it plays, the player reports the range actually played every 10 seconds;
 * the server decides how much of it to credit. When the URL expires mid-lesson,
 * a fresh one is fetched and playback continues from the same moment.
 */
export function VideoPlayer({ lessonId, duration, resumeAt, watched, needed, completed, tracking }: Props) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState({ watched, completed });
  const rangeStart = useRef<number | null>(null);
  // Last position reached by normal playback. During a seek currentTime already
  // points at the destination, so the skipped stretch must not be reported as played.
  const lastTime = useRef(0);
  const resumeFrom = useRef(resumeAt > 0 && resumeAt < duration - 3 ? resumeAt : 0);
  const refreshing = useRef(false);

  const fetchUrl = useCallback(async () => {
    const res = await fetch(`/api/lessons/${lessonId}/stream`, { cache: "no-store" });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? "The video couldn't be loaded.");
    }
    return ((await res.json()) as { url: string }).url;
  }, [lessonId]);

  useEffect(() => {
    let cancelled = false;
    fetchUrl()
      .then((url) => !cancelled && setSrc(url))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [fetchUrl]);

  const send = useCallback(
    async (body: { from?: number; to?: number; active: boolean }, keepalive = false) => {
      if (!tracking) return;
      try {
        const res = await fetch(`/api/lessons/${lessonId}/heartbeat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          keepalive,
        });
        if (!res.ok) return;
        const hb = (await res.json()) as Heartbeat;
        setState({ watched: hb.watchedSegments, completed: hb.completed });
        if (hb.justCompleted) {
          if (hb.certificateCode) {
            toast.success("Course complete. Your certificate is ready.", {
              action: { label: "View", onClick: () => router.push(`/certificates/${hb.certificateCode}`) },
            });
          } else {
            toast.success("Lesson complete.");
          }
          router.refresh();
        }
      } catch {
        // A missed heartbeat only delays credit; the next one carries the range forward.
      }
    },
    [lessonId, router, tracking],
  );

  /** Report the range played since the last report, then start a new one at the current time. */
  const flush = useCallback(
    (keepalive = false) => {
      const v = video.current;
      if (!v || rangeStart.current === null) return;
      const from = rangeStart.current;
      const to = v.seeking ? lastTime.current : v.currentTime;
      rangeStart.current = v.paused || v.seeking ? null : to;
      if (to > from) void send({ from, to, active: true }, keepalive);
    },
    [send],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      if (video.current && !video.current.paused) flush();
    }, BEAT_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onHide);
      flush(true);
    };
  }, [flush]);

  // Notes can ask the player to jump to their timestamp.
  useEffect(() => {
    const onSeek = (e: Event) => {
      const t = (e as CustomEvent<number>).detail;
      if (video.current && Number.isFinite(t)) {
        video.current.currentTime = t;
        video.current.focus();
      }
    };
    window.addEventListener("skillhub:seek", onSeek);
    return () => window.removeEventListener("skillhub:seek", onSeek);
  }, []);

  const onError = async () => {
    const v = video.current;
    if (!v || refreshing.current) return;
    // Most likely the presigned URL expired. Get a new one and carry on from here.
    refreshing.current = true;
    resumeFrom.current = v.currentTime;
    try {
      setSrc(await fetchUrl());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      refreshing.current = false;
    }
  };

  const pct = Math.min(100, Math.round((state.watched / Math.max(1, needed)) * 100));

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-border bg-black">
        {error ? (
          <div className="grid aspect-video place-items-center p-6 text-center text-muted-foreground" role="alert">
            {error}
          </div>
        ) : src ? (
          <video
            ref={video}
            src={src}
            controls
            playsInline
            preload="metadata"
            data-lesson-player
            className="aspect-video w-full bg-black"
            controlsList="nodownload"
            onLoadedMetadata={() => {
              if (video.current && resumeFrom.current > 0) video.current.currentTime = resumeFrom.current;
            }}
            onPlay={() => {
              // Marks the start of real playback time on the server, then measures from here.
              if (video.current) rangeStart.current = video.current.currentTime;
              void send({ active: false });
            }}
            onTimeUpdate={() => {
              if (video.current && !video.current.seeking) lastTime.current = video.current.currentTime;
            }}
            onPause={() => flush()}
            onSeeking={() => flush()}
            onSeeked={() => {
              if (!video.current) return;
              lastTime.current = video.current.currentTime;
              if (!video.current.paused) rangeStart.current = video.current.currentTime;
            }}
            onEnded={() => flush()}
            onError={onError}
          >
            Your browser can&apos;t play this video.
          </video>
        ) : (
          <div className="aspect-video w-full animate-pulse bg-muted" aria-label="Loading video" />
        )}
      </div>
      {tracking && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm" aria-live="polite">
          {state.completed ? (
            <span className="rounded-md bg-sage/15 px-2 py-0.5 text-sage">Watched</span>
          ) : (
            <>
              <span className="h-1.5 w-40 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-sky" style={{ width: `${pct}%` }} />
              </span>
              <span className="text-muted-foreground tabular">{pct}% of the way to complete</span>
            </>
          )}
          {resumeAt > 0 && !state.completed && <span className="text-muted-foreground">Resumes at {formatClock(resumeAt)}</span>}
        </div>
      )}
      {!tracking && (
        <p className="mt-3 text-sm text-muted-foreground">
          Playing through a 10-minute signed link. <Link href="/teach" className="text-rose hover:underline">Back to teaching</Link>
        </p>
      )}
    </div>
  );
}
