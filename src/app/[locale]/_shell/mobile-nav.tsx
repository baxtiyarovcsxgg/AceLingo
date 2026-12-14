"use client";

import { Menu } from "lucide-react";
import { type ReactNode, useState } from "react";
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

/**
 * Below the lg breakpoint the sidebar becomes a drawer opened from the top bar. `footer` holds
 * controls that do not fit the top bar on small phones (language and theme).
 */
export function MobileNav({
  openLabel,
  closeLabel,
  title,
  footer,
}: {
  openLabel: string;
  closeLabel: string;
  title: string;
  footer?: ReactNode;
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
        {footer ? <div className="mt-auto border-t pt-4 sm:hidden">{footer}</div> : null}
      </SheetContent>
    </Sheet>
  );
}
