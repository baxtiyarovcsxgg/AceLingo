import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Decorative; the surrounding element carries the accessible loading text. */
export function Spinner({ className, ...props }: ComponentProps<"svg">) {
  return <LoaderCircle aria-hidden className={cn("size-4 animate-spin", className)} {...props} />;
}
