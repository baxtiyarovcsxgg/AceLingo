import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { serverEnv } from "@/lib/env/server";

// Developer-only pages (design tokens now, component gallery in task 1.5). Never served in
// production. Their text is not translated on purpose: they are not part of the product.
export default function DevLayout({ children }: Readonly<{ children: ReactNode }>) {
  if (serverEnv.APP_ENV === "production") notFound();
  return children;
}
