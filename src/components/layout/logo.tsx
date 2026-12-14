import { cn } from "@/lib/utils";

/** Wordmark: a gradient "A" tile plus the product name (a brand name, never translated). */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)} dir="ltr">
      <span
        aria-hidden
        className="bg-brand-gradient inline-flex size-8 items-center justify-center rounded-md font-display text-sm font-bold shadow-soft"
      >
        A
      </span>
      <span
        className={cn("font-display text-lg font-semibold tracking-tight", compact && "sr-only")}
      >
        AceLingo
      </span>
    </span>
  );
}
