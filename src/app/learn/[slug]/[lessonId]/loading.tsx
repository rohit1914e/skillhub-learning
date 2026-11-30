import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true" aria-label="Loading lesson">
      <div className="h-14 border-b border-border" />
      <div className="flex flex-1">
        <div className="hidden w-80 space-y-3 border-r border-border p-5 lg:block">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
        <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-3 h-10 w-96 max-w-full" />
          <Skeleton className="mt-6 aspect-video w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
