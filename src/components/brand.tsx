import Link from "next/link";
import { cn } from "@/lib/utils";

/** The mark is the path rail in miniature: a video stop, a reading stop and a quiz stop on one line. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden="true">
      <path d="M6 26 C 12 26, 10 16, 16 16 S 20 6, 26 6" fill="none" stroke="var(--lavender)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="6" cy="26" r="3.6" fill="var(--sage)" />
      <rect x="12.6" y="12.6" width="6.8" height="6.8" rx="1.6" fill="var(--sky)" />
      <rect x="22.4" y="2.4" width="7.2" height="7.2" rx="1" transform="rotate(45 26 6)" fill="var(--rose)" />
    </svg>
  );
}

export function Brand({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-md", className)}>
      <BrandMark />
      <span className="font-heading text-xl font-semibold tracking-tight">SkillHub</span>
    </Link>
  );
}
