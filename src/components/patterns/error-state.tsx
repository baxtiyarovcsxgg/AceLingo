import { TriangleAlert } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { StatePanel } from "./state-panel";

/**
 * Something failed. Announced to screen readers when it appears. Never shows raw error
 * messages: callers pass translated, user-safe text and a retry action where one exists.
 */
export function ErrorState({
  icon = <TriangleAlert />,
  className,
  ...props
}: ComponentProps<typeof StatePanel>) {
  return (
    <StatePanel
      role="alert"
      data-state="error"
      icon={icon}
      className={cn(
        "border-destructive/60 [&_[data-slot=state-icon]]:bg-destructive [&_[data-slot=state-icon]]:text-destructive-foreground",
        className,
      )}
      {...props}
    />
  );
}
