/** How the dashboard lists the caller's organizations (task 1.21). */
export type OrgRole = "student" | "teacher" | "institution_admin";
export type MyOrganization = {
  id: string;
  name: string;
  type: "school" | "language_school" | "company" | "other" | "personal";
  roles: OrgRole[];
};

const roleOrder: OrgRole[] = ["institution_admin", "teacher", "student"];

/** Groups membership rows by organization, roles in a fixed order, the personal space first. */
export function groupMemberships(
  rows: { role: OrgRole; organization: Omit<MyOrganization, "roles"> }[],
): MyOrganization[] {
  const byOrg = new Map<string, MyOrganization>();
  for (const { role, organization } of rows) {
    const entry = byOrg.get(organization.id) ?? { ...organization, roles: [] };
    if (!entry.roles.includes(role)) entry.roles.push(role);
    byOrg.set(organization.id, entry);
  }
  return [...byOrg.values()]
    .map((org) => ({
      ...org,
      roles: [...org.roles].sort((a, b) => roleOrder.indexOf(a) - roleOrder.indexOf(b)),
    }))
    .sort(
      (a, b) =>
        Number(b.type === "personal") - Number(a.type === "personal") ||
        a.name.localeCompare(b.name),
    );
}
