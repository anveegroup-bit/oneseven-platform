import { requireSession } from "@/lib/auth";
import { leadFormOptions } from "@/lib/capital-data";
import { ActionForm } from "@/components/action-form";
import { LeadFields } from "@/components/lead-fields";
import { PageHeader } from "@/components/ui";
import { createLead } from "../../actions";

export const metadata = { title: "New lead · Capital" };

export default async function NewLead() {
  const s = await requireSession({ app: "capital" });
  const opts = await leadFormOptions(s.org.id);
  return (
    <>
      <PageHeader
        title="New lead"
        crumbs={[{ href: "/capital", label: "Capital" }, { href: "/capital/leads", label: "Leads" }]}
      />
      <ActionForm action={createLead} className="card max-w-4xl space-y-6 p-6">
        <LeadFields {...opts} currentUserId={s.user.id} />
        <p className="text-sm text-slate-600">A document checklist is created for the loan type you choose.</p>
        <button className="btn-primary">Create lead</button>
      </ActionForm>
    </>
  );
}
