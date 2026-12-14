import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shared layout for empty, error and coming-soon states. Text always comes from the caller. */
export function StatePanel({
  icon,
  title,
  description,
  action,
  className,
  headingLevel: Heading = "h2",
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  headingLevel?: "h1" | "h2" | "h3" | "h4";
}) {
  return (
    <section
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed bg-surface px-6 py-10 text-center text-surface-foreground",
        className,
      )}
      {...props}
    >
      {icon ? (
        <div
          aria-hidden
          data-slot="state-icon"
          className="flex size-12 items-center justify-center rounded-full bg-subtle text-subtle-foreground [&_svg]:size-6"
        >
          {icon}
        </div>
      ) : null}
      <Heading className="text-lg font-semibold">{title}</Heading>
      {description ? (
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </section>
  );
}
