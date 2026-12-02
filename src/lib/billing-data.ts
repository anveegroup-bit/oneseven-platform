import "server-only";
import { db } from "./db";
import type { EditorInitial } from "@/components/doc-editor";

export async function editorOptions(orgId: string) {
  const [customers, items, profile] = await Promise.all([
    db.customer.findMany({ where: { organizationId: orgId }, orderBy: { name: "asc" }, select: { id: true, name: true, stateCode: true, gstin: true } }),
    db.item.findMany({ where: { organizationId: orgId, active: true }, orderBy: { name: "asc" } }),
    db.billingProfile.findUnique({ where: { organizationId: orgId } }),
  ]);
  return {
    customers,
    items: items.map((i) => ({ id: i.id, name: i.name, hsnSac: i.hsnSac, unit: i.unit, rate: Number(i.rate), gstRate: Number(i.gstRate) })),
    profile,
  };
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function blankInitial(type: "QUOTE" | "INVOICE", customerId = ""): EditorInitial {
  const today = new Date();
  const due = new Date(today.getTime() + (type === "INVOICE" ? 15 : 30) * 864e5);
  return { customerId, issueDate: iso(today), dueDate: iso(due), notes: "", lines: [] };
}

export function initialFromDoc(d: {
  id: string; customerId: string; issueDate: Date; dueDate: Date | null; notes: string | null;
  lines: { description: string; hsnSac: string | null; qty: unknown; unit: string; rate: unknown; discountPct: unknown; gstRate: unknown }[];
}): EditorInitial {
  return {
    id: d.id, customerId: d.customerId, issueDate: iso(d.issueDate), dueDate: d.dueDate ? iso(d.dueDate) : "", notes: d.notes ?? "",
    lines: d.lines.map((l) => ({
      description: l.description, hsnSac: l.hsnSac ?? "", qty: String(Number(l.qty)), unit: l.unit,
      rate: String(Number(l.rate)), discountPct: String(Number(l.discountPct)), gstRate: String(Number(l.gstRate)),
    })),
  };
}
