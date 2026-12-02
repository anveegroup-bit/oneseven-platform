import Link from "next/link";
import { canEdit, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { GST_STATES, stateName } from "@/lib/gst";
import { inr } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { Empty, OS, PageHeader } from "@/components/ui";
import { saveCustomer } from "../actions";

export const metadata = { title: "Customers · Billing" };

export default async function Customers() {
  const s = await requireSession({ app: "billing" });
  const customers = await db.customer.findMany({
    where: { organizationId: s.org.id }, orderBy: { name: "asc" },
    include: { docs: { where: { type: "INVOICE", status: { in: ["ISSUED", "PARTIAL"] } }, select: { total: true, amountPaid: true } } },
  });
  const edit = canEdit(s.role);
  return (
    <>
      <PageHeader eyebrow={<><OS /> Billing</>} title="Customers" subtitle="The people and businesses you bill." />
      <div className={`grid grid-cols-1 gap-6 ${edit ? "lg:grid-cols-[1fr_360px]" : ""}`}>
        {customers.length ? (
          <ul className="min-w-0 space-y-3">
            {customers.map((c) => {
              const due = c.docs.reduce((n, d) => n + Number(d.total) - Number(d.amountPaid), 0);
              return (
                <li key={c.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-[17px] text-ink">{c.name}</p>
                    <p className="text-sm text-muted-2">{[c.gstin, stateName(c.stateCode), c.email, c.phone].filter(Boolean).join(" · ") || "No details yet"}</p>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    {due > 0 && <span className="text-amber-200">{inr(due)} due</span>}
                    {edit && <Link className="link" href={`/billing/invoices/new?customer=${c.id}`}>New invoice</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <Empty title="No customers yet.">Add your first customer to start invoicing.</Empty>}
        {edit && (
          <section className="card self-start p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-4 text-xl">Add customer</h2>
            <InfoForm action={saveCustomer} className="space-y-3">
              <div><label className="label" htmlFor="name">Name *</label><input className="input" id="name" name="name" required /></div>
              <div><label className="label" htmlFor="gstin">GSTIN (if registered)</label><input className="input uppercase" id="gstin" name="gstin" maxLength={15} placeholder="27ABCDE1234F1Z5" /></div>
              <div>
                <label className="label" htmlFor="stateCode">State</label>
                <select className="input" id="stateCode" name="stateCode" defaultValue="">
                  <option value="">Same as GSTIN / your state</option>
                  {GST_STATES.map((st) => <option key={st.code} value={st.code}>{st.code} · {st.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" /></div>
                <div><label className="label" htmlFor="phone">Phone</label><input className="input" id="phone" name="phone" type="tel" /></div>
              </div>
              <div><label className="label" htmlFor="address">Address</label><input className="input" id="address" name="address" /></div>
              <div><label className="label" htmlFor="city">City</label><input className="input" id="city" name="city" /></div>
              <button className="btn-primary w-full">Add customer</button>
            </InfoForm>
          </section>
        )}
      </div>
    </>
  );
}
