"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const OPTIONS = ["light", "dark", "system"] as const;
type ThemeOption = (typeof OPTIONS)[number];

const subscribe = () => () => {};
const useIsClient = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

/**
 * Light / dark / system choice as a radio group. Labels are passed in, so callers supply
 * translated text once i18n lands (task 1.6).
 */
export function ThemeSwitcher({
  label,
  optionLabels,
}: Readonly<{ label: string; optionLabels: Record<ThemeOption, string> }>) {
  const { theme, setTheme } = useTheme();
  const isClient = useIsClient();
  const current = isClient ? (theme ?? "system") : undefined;

  return (
    <fieldset className="inline-flex gap-1 rounded-md border border-input p-1">
      <legend className="sr-only">{label}</legend>
      {OPTIONS.map((option) => (
        <label
          key={option}
          className="cursor-pointer rounded-sm px-3 py-1.5 text-sm text-muted-foreground transition-colors duration-(--duration-fast) has-checked:bg-subtle has-checked:text-subtle-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring"
        >
          <input
            type="radio"
            name="theme"
            value={option}
            checked={current === option}
            onChange={() => setTheme(option)}
            className="sr-only"
          />
          {optionLabels[option]}
        </label>
      ))}
    </fieldset>
  );
}
