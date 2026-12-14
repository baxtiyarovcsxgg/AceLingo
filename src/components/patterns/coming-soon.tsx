import { Sparkles } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { StatePanel } from "./state-panel";

/**
 * A feature, course level or language that exists in the product map but has no content or
 * implementation yet. Used instead of dead buttons or pretending content exists.
 */
export function ComingSoon({
  badge,
  title,
  icon = <Sparkles />,
  ...props
}: ComponentProps<typeof StatePanel> & { badge: ReactNode }) {
  return (
    <StatePanel
      data-state="coming-soon"
      icon={icon}
      title={
        <span className="flex flex-col items-center gap-2">
          <Badge>{badge}</Badge>
          {title}
        </span>
      }
      {...props}
    />
  );
}
