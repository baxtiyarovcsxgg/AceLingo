import { ShieldCheck, ShieldOff } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { getAssurance } from "../account";
import { maxAuthenticators } from "../mfa";
import { AuthenticatorSetup } from "./authenticator-setup";
import { RemoveAuthenticator } from "./remove-authenticator";

/** Two-step verification: status, the user's authenticators, and adding or removing one. */
export async function SecurityPanel() {
  const t = await getTranslations("Auth");
  const { factors } = await getAssurance();
  const on = factors.length > 0;

  return (
    <section
      aria-labelledby="mfa-heading"
      className="flex flex-col gap-4 rounded-xl border bg-surface p-6 text-surface-foreground shadow-card"
    >
      <header className="flex flex-wrap items-center gap-3">
        {on ? (
          <ShieldCheck className="size-5 text-success" aria-hidden />
        ) : (
          <ShieldOff className="size-5 text-muted-foreground" aria-hidden />
        )}
        <h2 id="mfa-heading" className="text-lg font-semibold">
          {t("mfaHeading")}
        </h2>
        <Badge variant={on ? "default" : "outline"} data-testid="mfa-status">
          {on ? t("mfaOn") : t("mfaOff")}
        </Badge>
      </header>
      <p className="text-sm text-muted-foreground">{on ? t("mfaOnBody") : t("mfaOffBody")}</p>

      {on ? (
        <ul className="flex flex-col divide-y rounded-lg border">
          {factors.map((factor, i) => {
            const label = t("authenticatorLabel", { n: i + 1 });
            return (
              <li key={factor.id} className="flex items-center justify-between gap-3 p-3">
                <span className="text-sm font-medium">{label}</span>
                <RemoveAuthenticator
                  factorId={factor.id}
                  label={label}
                  last={factors.length === 1}
                />
              </li>
            );
          })}
        </ul>
      ) : null}

      {factors.length === 1 ? (
        <p className="text-sm text-muted-foreground">{t("mfaBackupHint")}</p>
      ) : null}
      {factors.length < maxAuthenticators ? <AuthenticatorSetup backup={on} /> : null}
    </section>
  );
}
