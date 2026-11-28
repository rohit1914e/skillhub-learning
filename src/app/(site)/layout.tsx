import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="flex-1">{children}</div>
      <footer className="no-print border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <p>SkillHub, a portfolio project by Rohit A.</p>
          <p>Certificates can be checked at /certificates/&lt;code&gt;.</p>
        </div>
      </footer>
    </>
  );
}
