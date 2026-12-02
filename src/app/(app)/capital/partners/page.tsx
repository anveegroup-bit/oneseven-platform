import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { inr } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Empty, PageHeader , OS } from "@/components/ui";
import { createPartner, toggleActive } from "../actions";

export const metadata = { title: "Partners · Capital" };

export default async function Partners() {
  const s = await requireSession({ app: "capital" });
  const partners = await db.partner.findMany({
    where: { organizationId: s.org.id },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { leads: { select: { stage: true, disbursedAmount: true } } },
  });
  const manage = canManage(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> Capital</>} title="Partners" subtitle="Sub-DSAs, connectors and referral partners who bring you leads." />
      <div className={`grid grid-cols-1 gap-6 ${manage ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        {partners.length ? (
          <div className="card relative overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead className="border-b border-line bg-soft">
                <tr><th className="th">Partner</th><th className="th text-right">Payout</th><th className="th text-right">Leads</th><th className="th text-right">Disbursed</th><th className="th"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {partners.map((p) => {
                  const disb = p.leads.filter((l) => l.stage === "DISBURSED");
                  return (
                    <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                      <td className="td">
                        <span className="font-normal">{p.name}</span>
                        <span className="block text-xs text-muted-2">{[p.city, p.phone, p.email].filter(Boolean).join(" · ") || "—"}</span>
                      </td>
                      <td className="td text-right">{Number(p.payoutPercent)}%</td>
                      <td className="td text-right">{p.leads.length}</td>
                      <td className="td text-right">{inr(disb.reduce((n, l) => n + Number(l.disbursedAmount ?? 0), 0), { compact: true })} <span className="text-xs text-muted-2">({disb.length})</span></td>
                      <td className="td text-right">
                        {manage && (
                          <form action={toggleActive}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value="partner" />
                            <button className="text-sm link">{p.active ? "Deactivate" : "Activate"}</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No partners yet.">Add sub-DSAs and connectors to track who brings each lead.</Empty>
        )}
        {manage && (
          <section className="card p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-3 text-xl text-ink">Add partner</h2>
            <ActionForm action={createPartner} className="space-y-3">
              <div><label className="label" htmlFor="name">Name *</label><input className="input" id="name" name="name" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="phone">Phone</label><input className="input" id="phone" name="phone" type="tel" /></div>
                <div><label className="label" htmlFor="city">City</label><input className="input" id="city" name="city" /></div>
              </div>
              <div><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" /></div>
              <div>
                <label className="label" htmlFor="payoutPercent">Payout % of disbursal</label>
                <input className="input" id="payoutPercent" name="payoutPercent" type="number" step="0.01" min="0" max="10" defaultValue="0.5" />
              </div>
              <button className="btn-primary w-full">Add partner</button>
            </ActionForm>
          </section>
        )}
      </div>
    </>
  );
}
