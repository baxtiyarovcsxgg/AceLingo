import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "../actions";

/** A plain form, so signing out works before JavaScript loads. */
export function SignOutButton({
  locale,
  label,
  compact = false,
}: {
  locale: string;
  label: string;
  compact?: boolean;
}) {
  return (
    <form action={signOut}>
      <input type="hidden" name="locale" value={locale} />
      <Button
        type="submit"
        variant={compact ? "ghost" : "secondary"}
        size={compact ? "sm" : "default"}
        aria-label={compact ? label : undefined}
      >
        <LogOut aria-hidden />
        <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{label}</span>
      </Button>
    </form>
  );
}
