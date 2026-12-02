import Link from "next/link";
import { canEdit, requireSession } from "@/lib/auth";
import { DocList } from "@/components/doc-list";
import { OS, PageHeader } from "@/components/ui";

export const metadata = { title: "Quotations · Billing" };

export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const s = await requireSession({ app: "billing" });
  const { f } = await searchParams;
  return (
    <>
      <PageHeader
        eyebrow={<><OS /> Billing</>}
        title="Quotations"
        actions={canEdit(s.role) ? <Link href="/billing/quotes/new" className="btn-primary">New quotation</Link> : undefined}
      />
      <DocList orgId={s.org.id} type="QUOTE" filter={f} base="/billing/quotes" />
    </>
  );
}
