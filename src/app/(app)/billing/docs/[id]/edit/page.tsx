import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { editorOptions, initialFromDoc } from "@/lib/billing-data";
import { DocEditor } from "@/components/doc-editor";
import { OS, PageHeader } from "@/components/ui";
import { saveDoc } from "../../../actions";

export const metadata = { title: "Edit draft · Billing" };

export default async function EditDoc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession({ app: "billing", roles: ["OWNER", "ADMIN", "MANAGER", "AGENT"] });
  const doc = await db.billDoc.findFirst({ where: { id, organizationId: s.org.id }, include: { lines: { orderBy: { position: "asc" } } } });
  if (!doc) notFound();
  if (doc.status !== "DRAFT") redirect(`/billing/docs/${id}`);
  const o = await editorOptions(s.org.id);
  const list = doc.type === "INVOICE" ? { href: "/billing/invoices", label: "Invoices" } : { href: "/billing/quotes", label: "Quotations" };
  return (
    <>
      <PageHeader eyebrow={<><OS /> Billing</>} title={`Edit draft ${doc.type === "INVOICE" ? "invoice" : "quotation"}`} crumbs={[list]} />
      <DocEditor type={doc.type} customers={o.customers} items={o.items} orgState={o.profile!.stateCode} initial={initialFromDoc(doc)} action={saveDoc} />
    </>
  );
}
