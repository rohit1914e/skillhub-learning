"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { ListTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/** The curriculum in a drawer on screens too narrow for the sidebar. Closes when a lesson is chosen. */
export function CurriculumDrawer({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  return (
    <Sheet open={open} onOpenChange={(o) => setOpenAt(o ? pathname : null)}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Show lessons">
          <ListTree aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[min(22rem,90vw)] overflow-y-auto py-5">
        <SheetTitle className="px-4 font-heading">Lessons</SheetTitle>
        <div className="mt-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
