import type { ComponentProps } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Skeleton rows with an accessible, translated label announced politely. */
export function LoadingState({
  label,
  rows = 3,
  className,
  ...props
}: ComponentProps<"div"> & { label: string; rows?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-state="loading"
      className={cn("flex flex-col gap-3", className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn("h-4", i === rows - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}
