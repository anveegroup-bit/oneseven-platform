import { LOAN_TYPES } from "@/lib/capital";

type Opt = { id: string; name: string };
type Defaults = Partial<{
  applicantName: string; phone: string; email: string | null; city: string | null; businessName: string | null;
  loanType: string; amountRequested: unknown; monthlyIncome: unknown; source: string | null;
  lenderId: string | null; partnerId: string | null; assignedToId: string | null; nextFollowUpAt: Date | null;
}>;

const val = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const dateVal = (d?: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export function LeadFields({
  lenders, partners, members, d = {}, currentUserId,
}: { lenders: Opt[]; partners: Opt[]; members: Opt[]; d?: Defaults; currentUserId: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="applicantName">Applicant name *</label>
        <input className="input" id="applicantName" name="applicantName" required defaultValue={val(d.applicantName)} />
      </div>
      <div>
        <label className="label" htmlFor="phone">Phone *</label>
        <input className="input" id="phone" name="phone" type="tel" required placeholder="+91" defaultValue={val(d.phone)} />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" defaultValue={val(d.email)} />
      </div>
      <div>
        <label className="label" htmlFor="city">City</label>
        <input className="input" id="city" name="city" defaultValue={val(d.city)} />
      </div>
      <div>
        <label className="label" htmlFor="businessName">Business name</label>
        <input className="input" id="businessName" name="businessName" defaultValue={val(d.businessName)} />
      </div>
      <div>
        <label className="label" htmlFor="loanType">Loan type *</label>
        <select className="input" id="loanType" name="loanType" defaultValue={d.loanType ?? "BUSINESS"}>
          {LOAN_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="amountRequested">Amount requested (₹) *</label>
        <input className="input" id="amountRequested" name="amountRequested" type="number" min="1" step="1" required defaultValue={val(d.amountRequested)} />
      </div>
      <div>
        <label className="label" htmlFor="monthlyIncome">Monthly income or turnover (₹)</label>
        <input className="input" id="monthlyIncome" name="monthlyIncome" type="number" min="0" step="1" defaultValue={val(d.monthlyIncome)} />
      </div>
      <div>
        <label className="label" htmlFor="source">Source</label>
        <select className="input" id="source" name="source" defaultValue={d.source ?? ""}>
          <option value="">Not set</option>
          {["Website", "Partner", "Walk-in", "Referral", "Campaign", "Existing customer"].map((x) => <option key={x}>{x}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="partnerId">Partner (sub-DSA)</label>
        <select className="input" id="partnerId" name="partnerId" defaultValue={d.partnerId ?? ""}>
          <option value="">None</option>
          {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="lenderId">Lender</label>
        <select className="input" id="lenderId" name="lenderId" defaultValue={d.lenderId ?? ""}>
          <option value="">Not decided</option>
          {lenders.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="assignedToId">Assigned to</label>
        <select className="input" id="assignedToId" name="assignedToId" defaultValue={d.assignedToId ?? currentUserId}>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="nextFollowUpAt">Next follow-up</label>
        <input className="input" id="nextFollowUpAt" name="nextFollowUpAt" type="date" defaultValue={dateVal(d.nextFollowUpAt)} />
      </div>
    </div>
  );
}
