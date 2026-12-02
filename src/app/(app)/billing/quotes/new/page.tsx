import Link from "next/link";
import { canEdit, requireSession } from "@/lib/auth";
import { blankInitial, editorOptions } from "@/lib/billing-data";
import { DocEditor } from "@/components/doc-editor";
import { SetupNotice } from "@/components/billing-ui";
import { Empty, OS, PageHeader } from "@/components/ui";
import { saveDoc } from "../../actions";

export const metadata = { title: "New quotation · Billing" };

export default async function Page({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const s = await requireSession({ app: "billing", roles: ["OWNER", "ADMIN", "MANAGER", "AGENT"] });
  const { customer } = await searchParams;
  const o = await editorOptions(s.org.id);
  return (
    <>
      <PageHeader eyebrow={<><OS /> Billing</>} title="New quotation" crumbs={[{ href: "/billing/quotes", label: "Quotations" }]} />
      {!o.profile ? (
        <SetupNotice admin={s.role === "OWNER" || s.role === "ADMIN"} />
      ) : o.customers.length === 0 ? (
        <Empty title="Add a customer first.">
          <Link className="link" href="/billing/customers">Add a customer</Link>
        </Empty>
      ) : (
        canEdit(s.role) && (
          <DocEditor type="QUOTE" customers={o.customers} items={o.items} orgState={o.profile.stateCode} initial={blankInitial("QUOTE", customer)} action={saveDoc} />
        )
      )}
    </>
  );
}
