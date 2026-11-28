import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** A read-only star rating with its number spelled out for screen readers. */
export function Stars({ value, className, size = 14 }: { value: number; className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-amber", className)} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} width={size} height={size} aria-hidden="true" className={i <= Math.round(value) ? "fill-current" : "opacity-35"} />
      ))}
    </span>
  );
}
