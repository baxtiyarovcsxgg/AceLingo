"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "light", Icon: Sun },
  { value: "dark", Icon: Moon },
  { value: "system", Icon: Monitor },
] as const;
type ThemeOption = (typeof OPTIONS)[number]["value"];

const subscribe = () => () => {};
const useIsClient = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

/**
 * Light / dark / system choice as a radio group (arrow keys move between options).
 * Labels are passed in translated; `compact` shows icons only, with labels for screen readers.
 */
export function ThemeSwitcher({
  label,
  optionLabels,
  compact = false,
}: Readonly<{ label: string; optionLabels: Record<ThemeOption, string>; compact?: boolean }>) {
  const { theme, setTheme } = useTheme();
  const isClient = useIsClient();
  const name = useId();
  const current = isClient ? (theme ?? "system") : undefined;

  return (
    <fieldset className="inline-flex gap-0.5 rounded-md border border-input p-0.5">
      <legend className="sr-only">{label}</legend>
      {OPTIONS.map(({ value, Icon }) => (
        <label
          key={value}
          title={compact ? optionLabels[value] : undefined}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground has-checked:bg-subtle has-checked:text-subtle-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
            compact ? "size-8 justify-center" : "px-3 py-1.5",
          )}
        >
          <input
            type="radio"
            name={name}
            value={value}
            checked={current === value}
            onChange={() => setTheme(value)}
            className="sr-only"
          />
          <Icon className="size-4" aria-hidden />
          <span className={compact ? "sr-only" : undefined}>{optionLabels[value]}</span>
        </label>
      ))}
    </fieldset>
  );
}
