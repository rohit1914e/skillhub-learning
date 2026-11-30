import Link from "next/link";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="ruled grid min-h-dvh place-items-center px-6">
      <div className="max-w-md text-center">
        <Brand className="justify-center" />
        <h1 className="mt-10 text-4xl font-semibold">This stop isn&apos;t on any path</h1>
        <p className="mt-3 text-muted-foreground">The page doesn&apos;t exist, or it belongs to a course you&apos;re not enrolled in or don&apos;t teach.</p>
        <Button asChild className="mt-8" size="lg">
          <Link href="/courses">Browse the catalog</Link>
        </Button>
      </div>
    </div>
  );
}
