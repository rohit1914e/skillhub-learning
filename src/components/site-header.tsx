import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { HeaderNav, MobileMenu, UserMenu } from "@/components/header-client";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const links = [
    { href: "/courses", label: "Catalog" },
    ...(user ? [{ href: "/learning", label: "My learning" }] : []),
    ...(user ? [{ href: "/teach", label: user.isInstructor ? "Teach" : "Teach on SkillHub" }] : []),
  ];
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Brand />
        <HeaderNav links={links} />
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <UserMenu name={user.name} email={user.email} />
          ) : (
            <>
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild>
                <Link href="/register">Create account</Link>
              </Button>
            </>
          )}
          <MobileMenu links={links} signedIn={Boolean(user)} />
        </div>
      </div>
    </header>
  );
}
