import { Building2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getMyOrganizations } from "../membership";

/**
 * Dashboard card: the schools and teaching spaces the user belongs to, with their roles.
 * Organization workspaces open in a later phase, so the entries are not links yet.
 */
export async function MyOrganizationsCard() {
  const t = await getTranslations("Organizations");
  const organizations = await getMyOrganizations();
  return (
    <Card role="region" aria-labelledby="my-organizations-title">
      <div className="flex items-center gap-2">
        <Building2 aria-hidden className="size-5 text-muted-foreground" />
        <h2 id="my-organizations-title" className="text-lg font-semibold">
          {t("dashboardTitle")}
        </h2>
      </div>
      {organizations.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("dashboardEmpty")}</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {organizations.map((org) => (
            <li key={org.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
              <span className="font-medium">
                {org.type === "personal" ? t("personalSpace") : org.name}
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                {org.type === "personal" ? null : (
                  <span className="text-sm text-muted-foreground">{t(`types.${org.type}`)}</span>
                )}
                {org.roles.map((role) => (
                  <Badge key={role} variant="outline">
                    {t(`roles.${role}`)}
                  </Badge>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{t("workspacesSoon")}</p>
    </Card>
  );
}
