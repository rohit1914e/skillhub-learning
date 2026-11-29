"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatBytes, formatDuration } from "@/lib/format";

const TYPES = ["video/mp4", "video/webm"];
const MAX = 500 * 1024 * 1024;

type Phase = { kind: "idle" } | { kind: "reading" } | { kind: "uploading"; pct: number } | { kind: "verifying" } | { kind: "error"; message: string };

/** Reads a local video's duration in the browser (metadata only, nothing is decoded fully). */
function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (fn: () => void) => {
      URL.revokeObjectURL(url);
      fn();
    };
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration) && v.duration > 0) return done(() => resolve(v.duration));
      // Some recorders write no duration; seeking far forward makes the browser work it out.
      v.ontimeupdate = () => {
        v.ontimeupdate = null;
        done(() => resolve(v.duration));
      };
      v.currentTime = 1e9;
    };
    v.onerror = () => done(() => reject(new Error("This file couldn't be read as a video.")));
    v.src = url;
  });
}

function put(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage refused the upload (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(file);
  });
}

/**
 * Uploads straight from the browser to object storage with a presigned PUT, then
 * asks the server to verify the object and attach it. The app never handles the bytes.
 */
export function VideoUploader({ lessonId, hasVideo }: { lessonId: string; hasVideo: boolean }) {
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [file, setFile] = useState<File | null>(null);

  const upload = async () => {
    if (!file) return;
    try {
      if (!TYPES.includes(file.type)) throw new Error("Choose an MP4 or WebM video.");
      if (file.size > MAX) throw new Error("Videos can be up to 500 MB.");
      setPhase({ kind: "reading" });
      const durationSeconds = await readDuration(file);
      const res = await fetch(`/api/teach/lessons/${lessonId}/upload`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contentType: file.type, sizeBytes: file.size, durationSeconds }),
      });
      const body = (await res.json()) as { uploadUrl?: string; key?: string; error?: string };
      if (!res.ok || !body.uploadUrl || !body.key) throw new Error(body.error ?? "The upload couldn't start.");
      setPhase({ kind: "uploading", pct: 0 });
      await put(body.uploadUrl, file, (pct) => setPhase({ kind: "uploading", pct }));
      setPhase({ kind: "verifying" });
      const done = await fetch(`/api/teach/lessons/${lessonId}/upload/complete`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: body.key }),
      });
      const result = (await done.json()) as { error?: string; durationSeconds?: number };
      if (!done.ok) throw new Error(result.error ?? "The upload couldn't be verified.");
      toast.success(`Video uploaded (${formatDuration(result.durationSeconds ?? durationSeconds)}).`);
      setPhase({ kind: "idle" });
      setFile(null);
      if (input.current) input.current.value = "";
      router.refresh();
    } catch (e) {
      setPhase({ kind: "error", message: (e as Error).message });
    }
  };

  const busy = phase.kind === "reading" || phase.kind === "uploading" || phase.kind === "verifying";
  return (
    <div className="mt-4 grid gap-3">
      <label htmlFor={inputId} className="text-sm font-medium">
        {hasVideo ? "Replace the video" : "Choose a video file"}
      </label>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept="video/mp4,video/webm"
        disabled={busy}
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setPhase({ kind: "idle" });
        }}
        className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-foreground"
      />
      <p className="text-xs text-muted-foreground">MP4 or WebM, up to 500 MB.{file ? ` Selected: ${file.name}, ${formatBytes(file.size)}.` : ""}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={upload} disabled={!file || busy}>
          {busy ? "Uploading" : "Upload video"}
        </Button>
        <span className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {phase.kind === "reading" && "Reading the video's length"}
          {phase.kind === "uploading" && `Uploading to storage: ${phase.pct}%`}
          {phase.kind === "verifying" && "Checking the upload"}
        </span>
      </div>
      {phase.kind === "uploading" && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-sky" style={{ width: `${phase.pct}%` }} />
        </div>
      )}
      {phase.kind === "error" && (
        <p className="text-sm text-coral" role="alert">
          {phase.message}
        </p>
      )}
    </div>
  );
}
