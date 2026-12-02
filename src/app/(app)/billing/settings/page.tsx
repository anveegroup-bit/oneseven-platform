import { canAdmin, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { GST_STATES } from "@/lib/gst";
import { InfoForm } from "@/components/info-form";
import { OS, PageHeader } from "@/components/ui";
import { saveProfile } from "../actions";

export const metadata = { title: "Settings · Billing" };

export default async function BillingSettings() {
  const s = await requireSession({ app: "billing" });
  const p = await db.billingProfile.findUnique({ where: { organizationId: s.org.id } });
  const admin = canAdmin(s.role);
  const v = (x?: string | null) => x ?? "";
  return (
    <>
      <PageHeader eyebrow={<><OS /> Billing</>} title="Business details" subtitle="Printed on every quotation and invoice." />
      {!admin && <p className="mb-4 text-muted">Only owners and admins can change these.</p>}
      <InfoForm action={saveProfile} reset={false} className="max-w-3xl space-y-6">
        <fieldset disabled={!admin} className="space-y-6">
          <section className="card grid grid-cols-1 gap-4 p-[22px] sm:grid-cols-2">
            <h2 className="text-xl sm:col-span-2">Business</h2>
            <div className="sm:col-span-2"><label className="label" htmlFor="legalName">Legal name *</label><input className="input" id="legalName" name="legalName" required defaultValue={v(p?.legalName) || s.org.name} /></div>
            <div><label className="label" htmlFor="gstin">GSTIN</label><input className="input uppercase" id="gstin" name="gstin" maxLength={15} defaultValue={v(p?.gstin)} /></div>
            <div>
              <label className="label" htmlFor="stateCode">State *</label>
              <select className="input" id="stateCode" name="stateCode" defaultValue={p?.stateCode ?? "27"} required>
                {GST_STATES.map((st) => <option key={st.code} value={st.code}>{st.code} · {st.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2"><label className="label" htmlFor="address">Address</label><input className="input" id="address" name="address" defaultValue={v(p?.address)} /></div>
            <div><label className="label" htmlFor="city">City</label><input className="input" id="city" name="city" defaultValue={v(p?.city)} /></div>
            <div><label className="label" htmlFor="pincode">PIN code</label><input className="input" id="pincode" name="pincode" inputMode="numeric" maxLength={6} defaultValue={v(p?.pincode)} /></div>
            <div><label className="label" htmlFor="email">Billing email</label><input className="input" id="email" name="email" type="email" defaultValue={v(p?.email)} /></div>
            <div><label className="label" htmlFor="phone">Phone</label><input className="input" id="phone" name="phone" type="tel" defaultValue={v(p?.phone)} /></div>
          </section>
          <section className="card grid grid-cols-1 gap-4 p-[22px] sm:grid-cols-2">
            <h2 className="text-xl sm:col-span-2">Getting paid</h2>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="upiId">UPI ID</label>
              <input className="input" id="upiId" name="upiId" placeholder="business@okhdfcbank" defaultValue={v(p?.upiId)} />
              <p className="mt-1 text-sm text-muted-2">Shown as a QR code on payment links. Any UPI app can pay it.</p>
            </div>
            <div><label className="label" htmlFor="bankName">Bank name</label><input className="input" id="bankName" name="bankName" defaultValue={v(p?.bankName)} /></div>
            <div><label className="label" htmlFor="bankIfsc">IFSC</label><input className="input uppercase" id="bankIfsc" name="bankIfsc" maxLength={11} defaultValue={v(p?.bankIfsc)} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="bankAccount">Account number</label><input className="input" id="bankAccount" name="bankAccount" inputMode="numeric" defaultValue={v(p?.bankAccount)} /></div>
          </section>
          <section className="card grid grid-cols-1 gap-4 p-[22px] sm:grid-cols-2">
            <h2 className="text-xl sm:col-span-2">Numbering and terms</h2>
            <div><label className="label" htmlFor="invoicePrefix">Invoice prefix</label><input className="input uppercase" id="invoicePrefix" name="invoicePrefix" defaultValue={p?.invoicePrefix ?? "INV"} /></div>
            <div><label className="label" htmlFor="quotePrefix">Quotation prefix</label><input className="input uppercase" id="quotePrefix" name="quotePrefix" defaultValue={p?.quotePrefix ?? "QT"} /></div>
            <p className="text-sm text-muted-2 sm:col-span-2">Numbers look like INV/2026-27/0001 and restart each financial year (April).</p>
            <div className="sm:col-span-2"><label className="label" htmlFor="terms">Terms printed on invoices</label><textarea className="input min-h-24" id="terms" name="terms" defaultValue={v(p?.terms)} placeholder="e.g. Payment due within 15 days. Interest at 18% p.a. on late payments." /></div>
          </section>
          {admin && <button className="btn-primary">Save business details</button>}
        </fieldset>
      </InfoForm>
    </>
  );
}
