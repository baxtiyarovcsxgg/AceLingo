import type { ReactNode } from "react";

/** Title, lead and body of an auth screen. */
export function AuthCard({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-6 rounded-xl border bg-surface p-6 text-surface-foreground shadow-card sm:p-8">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {lead ? <p className="text-sm text-muted-foreground">{lead}</p> : null}
      </header>
      {children}
    </section>
  );
}
