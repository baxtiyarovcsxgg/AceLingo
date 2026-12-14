import { Inbox } from "lucide-react";
import type { ComponentProps } from "react";
import { StatePanel } from "./state-panel";

/** Nothing here yet, with an optional next step. */
export function EmptyState({ icon = <Inbox />, ...props }: ComponentProps<typeof StatePanel>) {
  return <StatePanel data-state="empty" icon={icon} {...props} />;
}
