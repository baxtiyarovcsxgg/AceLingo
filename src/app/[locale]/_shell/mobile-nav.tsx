"use client";

import { Menu } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { AppNav } from "./app-nav";

/** Below the lg breakpoint the sidebar becomes a drawer opened from the top bar. */
export function MobileNav({
  openLabel,
  closeLabel,
  title,
}: {
  openLabel: string;
  closeLabel: string;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={openLabel} className="lg:hidden">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent closeLabel={closeLabel}>
        <SheetTitle className="sr-only">{title}</SheetTitle>
        <SheetDescription>{title}</SheetDescription>
        <Logo />
        <AppNav onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
