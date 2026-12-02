import "server-only";
import { db } from "./db";

/** Options for lead forms: active lenders/partners and team members of the org. */
export async function leadFormOptions(orgId: string) {
  const [lenders, partners, members] = await Promise.all([
    db.lender.findMany({ where: { organizationId: orgId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.partner.findMany({ where: { organizationId: orgId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.membership.findMany({
      where: { organizationId: orgId, role: { not: "VIEWER" } },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);
  return { lenders, partners, members: members.map((m) => m.user).sort((a, b) => a.name.localeCompare(b.name)) };
}
