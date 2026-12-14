"use client";

import { Languages } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useTransition } from "react";
import { type EnabledLocale, enabledLocales, interfaceLocales } from "../locales";
import { usePathname, useRouter } from "../navigation";

/**
 * Interface language picker. A native <select> keeps keyboard and screen-reader behaviour
 * familiar on every platform; each option is written in its own language and script.
 */
export function LocaleSwitcher({ label }: Readonly<{ label: string }>) {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const id = useId();

  return (
    <div className="relative inline-flex items-center">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Languages
        className="pointer-events-none absolute start-2.5 size-4 text-muted-foreground"
        aria-hidden
      />
      <select
        id={id}
        value={locale}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value as EnabledLocale;
          startTransition(() => router.replace(pathname, { locale: next }));
        }}
        className="h-9 appearance-none rounded-md border border-input bg-background ps-8 pe-3 text-sm text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        {enabledLocales.map((code) => (
          <option key={code} value={code} lang={code}>
            {interfaceLocales[code].nativeName}
          </option>
        ))}
      </select>
    </div>
  );
}
