import { Brand } from "@/components/brand";
import { PathFigure } from "@/components/path-rail";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ruled grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)]">
      <aside className="hidden flex-col justify-between border-r border-border p-10 lg:flex">
        <Brand />
        <div className="max-w-md">
          <PathFigure className="mb-10 h-28 w-full" />
          <p className="font-heading text-3xl leading-tight font-semibold">Every lesson you finish moves you along the path.</p>
          <p className="mt-3 text-muted-foreground">
            Watch, read and test yourself. When every required lesson is done and every quiz passed, your certificate is issued with a public link anyone can check.
          </p>
        </div>
      </aside>
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mb-10 lg:hidden">
          <Brand />
        </div>
        {children}
      </main>
    </div>
  );
}
