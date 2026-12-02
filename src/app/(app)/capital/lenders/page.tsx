import { canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { LOAN_TYPES, loanLabel } from "@/lib/capital";
import { inr } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Empty, PageHeader } from "@/components/ui";
import { createLender, toggleActive } from "../actions";

export const metadata = { title: "Lenders · Capital" };

export default async function Lenders() {
  const s = await requireSession({ app: "capital" });
  const lenders = await db.lender.findMany({
    where: { organizationId: s.org.id },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { leads: { where: { stage: "DISBURSED" }, select: { disbursedAmount: true } }, _count: { select: { leads: true } } },
  });
  const manage = canManage(s.role);
  return (
    <>
      <PageHeader title="Lenders" subtitle="Banks and NBFCs you place loans with." crumbs={[{ href: "/capital", label: "Capital" }]} />
      <div className={`grid gap-6 ${manage ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        {lenders.length ? (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr><th className="th">Lender</th><th className="th">Products</th><th className="th text-right">Payout</th><th className="th text-right">Leads</th><th className="th text-right">Disbursed</th><th className="th"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lenders.map((l) => (
                  <tr key={l.id} className={l.active ? "" : "opacity-60"}>
                    <td className="td">
                      <span className="font-medium">{l.name}</span>
                      <span className="block text-xs text-slate-500">{l.type}{l.contactName ? ` · ${l.contactName}` : ""}{l.contactPhone ? ` · ${l.contactPhone}` : ""}</span>
                    </td>
                    <td className="td text-xs">{l.products.map(loanLabel).join(", ") || "—"}</td>
                    <td className="td text-right">{Number(l.payoutPercent)}%</td>
                    <td className="td text-right">{l._count.leads}</td>
                    <td className="td text-right">{inr(l.leads.reduce((n, x) => n + Number(x.disbursedAmount ?? 0), 0), { compact: true })}</td>
                    <td className="td text-right">
                      {manage && (
                        <form action={toggleActive}>
                          <input type="hidden" name="id" value={l.id} /><input type="hidden" name="kind" value="lender" />
                          <button className="text-sm text-brand-600 hover:underline">{l.active ? "Deactivate" : "Activate"}</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No lenders yet.">Add the banks and NBFCs you work with to track payouts.</Empty>
        )}

        {manage && (
          <section className="card p-5" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-3 font-semibold">Add lender</h2>
            <ActionForm action={createLender} className="space-y-3">
              <div><label className="label" htmlFor="name">Name *</label><input className="input" id="name" name="name" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="type">Type</label>
                  <select className="input" id="type" name="type">{["NBFC", "BANK", "FINTECH", "HFC"].map((t) => <option key={t}>{t}</option>)}</select>
                </div>
                <div><label className="label" htmlFor="payoutPercent">Payout %</label><input className="input" id="payoutPercent" name="payoutPercent" type="number" step="0.01" min="0" max="10" defaultValue="1" /></div>
              </div>
              <fieldset>
                <legend className="label">Products</legend>
                <div className="grid grid-cols-2 gap-1">
                  {LOAN_TYPES.map((t) => (
                    <label key={t.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="products" value={t.key} className="h-4 w-4" />{t.label}</label>
                  ))}
                </div>
              </fieldset>
              <div><label className="label" htmlFor="contactName">Contact person</label><input className="input" id="contactName" name="contactName" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="contactPhone">Phone</label><input className="input" id="contactPhone" name="contactPhone" type="tel" /></div>
                <div><label className="label" htmlFor="contactEmail">Email</label><input className="input" id="contactEmail" name="contactEmail" type="email" /></div>
              </div>
              <button className="btn-primary w-full">Add lender</button>
            </ActionForm>
          </section>
        )}
      </div>
    </>
  );
}
