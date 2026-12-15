"use client";

import {
  BookOpen,
  ChartNoAxesColumn,
  Languages,
  LayoutDashboard,
  type LucideIcon,
  Route,
  Settings,
  ShieldCheck,
  SpellCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Link, usePathname } from "@/modules/i18n/navigation";

type NavKey =
  | "dashboard"
  | "languages"
  | "learningPath"
  | "courses"
  | "vocabulary"
  | "progress"
  | "security"
  | "settings";

// Items without `href` are planned but not built: shown as "Soon", never as dead links.
const ITEMS: Array<{
  key: NavKey;
  Icon: LucideIcon;
  href?: "/dashboard" | "/languages" | "/security" | "/settings";
}> = [
  { key: "dashboard", Icon: LayoutDashboard, href: "/dashboard" },
  { key: "languages", Icon: Languages, href: "/languages" },
  { key: "learningPath", Icon: Route },
  { key: "courses", Icon: BookOpen },
  { key: "vocabulary", Icon: SpellCheck },
  { key: "progress", Icon: ChartNoAxesColumn },
  { key: "security", Icon: ShieldCheck, href: "/security" },
  { key: "settings", Icon: Settings, href: "/settings" },
];

export function AppNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("App");
  const tc = useTranslations("Common");
  const pathname = usePathname();

  return (
    <nav aria-label={t("navLabel")}>
      <ul className="flex flex-col gap-1">
        {ITEMS.map(({ key, Icon, href }) => {
          const base =
            "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast)";
          if (!href) {
            return (
              <li key={key}>
                <span aria-disabled="true" className={cn(base, "text-muted-foreground")}>
                  <Icon className="size-4" aria-hidden />
                  <span className="flex-1">{t(key)}</span>
                  <Badge variant="outline">{tc("soon")}</Badge>
                </span>
              </li>
            );
          }
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={key}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  base,
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active ? "bg-subtle text-subtle-foreground" : "text-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
