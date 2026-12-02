import { canEdit, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { GST_RATES } from "@/lib/gst";
import { inr } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { Empty, OS, PageHeader } from "@/components/ui";
import { saveItem, toggleItem } from "../actions";

export const metadata = { title: "Items · Billing" };

export default async function Items() {
  const s = await requireSession({ app: "billing" });
  const items = await db.item.findMany({ where: { organizationId: s.org.id }, orderBy: [{ active: "desc" }, { name: "asc" }] });
  const edit = canEdit(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> Billing</>} title="Items" subtitle="Products and services you sell, with their HSN/SAC code and GST rate." />
      <div className={`grid grid-cols-1 gap-6 ${edit ? "lg:grid-cols-[1fr_360px]" : ""}`}>
        {items.length ? (
          <ul className="min-w-0 space-y-3">
            {items.map((it) => (
              <li key={it.id} className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${it.active ? "" : "opacity-60"}`}>
                <div className="min-w-0">
                  <p className="text-[17px] text-ink">{it.name}</p>
                  <p className="text-sm text-muted-2">{it.hsnSac ? `HSN/SAC ${it.hsnSac} · ` : ""}GST {Number(it.gstRate)}% · per {it.unit}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-lg font-light">{inr(it.rate)}</span>
                  {edit && (
                    <form action={toggleItem}><input type="hidden" name="id" value={it.id} />
                      <button className="link cursor-pointer text-sm">{it.active ? "Hide" : "Show"}</button></form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title="No items yet.">Items fill in invoice lines for you.</Empty>}
        {edit && (
          <section className="card self-start p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-4 text-xl">Add item</h2>
            <InfoForm action={saveItem} className="space-y-3">
              <div><label className="label" htmlFor="name">Name *</label><input className="input" id="name" name="name" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="hsnSac">HSN/SAC</label><input className="input" id="hsnSac" name="hsnSac" inputMode="numeric" /></div>
                <div><label className="label" htmlFor="unit">Unit</label><input className="input" id="unit" name="unit" defaultValue="Nos" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="rate">Rate (₹, before GST)</label><input className="input" id="rate" name="rate" type="number" step="0.01" min="0" required /></div>
                <div><label className="label" htmlFor="gstRate">GST</label>
                  <select className="input" id="gstRate" name="gstRate" defaultValue="18">{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</select></div>
              </div>
              <button className="btn-primary w-full">Add item</button>
            </InfoForm>
          </section>
        )}
      </div>
    </>
  );
}
