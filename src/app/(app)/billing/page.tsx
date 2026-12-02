import Link from "next/link";
import { canAdmin, canEdit, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { date, inr } from "@/lib/format";
import { DocBadge, SetupNotice } from "@/components/billing-ui";
import { OS, PageHeader, Stat } from "@/components/ui";

export const metadata = { title: "Billing" };

export default async function BillingHome({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const s = await requireSession({ app: "billing" });
  const org = s.org.id;
  const { month } = await searchParams;
  const now = new Date();
  const [y, m] = /^\d{4}-\d{2}$/.test(month ?? "") ? month!.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const from = new Date(y, m - 1, 1), to = new Date(y, m, 1);
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const live = { organizationId: org, type: "INVOICE" as const, status: { notIn: ["DRAFT" as const, "CANCELLED" as const] } };

  const [profile, invoiced, collected, open, recent, rateRows] = await Promise.all([
    db.billingProfile.findUnique({ where: { organizationId: org } }),
    db.billDoc.aggregate({ where: { ...live, issueDate: { gte: from, lt: to } }, _sum: { total: true, subtotal: true, cgst: true, sgst: true, igst: true }, _count: true }),
    db.payment.aggregate({ where: { organizationId: org, status: "CONFIRMED", paidOn: { gte: from, lt: to } }, _sum: { amount: true }, _count: true }),
    db.billDoc.findMany({ where: { organizationId: org, type: "INVOICE", status: { in: ["ISSUED", "PARTIAL"] } }, select: { total: true, amountPaid: true, dueDate: true } }),
    db.billDoc.findMany({ where: { organizationId: org }, orderBy: { updatedAt: "desc" }, take: 6, include: { customer: { select: { name: true } } } }),
    db.billLine.groupBy({ by: ["gstRate"], where: { doc: { ...live, issueDate: { gte: from, lt: to } } }, _sum: { taxable: true, tax: true }, orderBy: { gstRate: "asc" } }),
  ]);

  const bal = (d: { total: unknown; amountPaid: unknown }) => Number(d.total) - Number(d.amountPaid);
  const outstanding = open.reduce((n, d) => n + bal(d), 0);
  const buckets = [
    { label: "Not yet due", test: (days: number) => days <= 0 },
    { label: "1–30 days late", test: (days: number) => days >= 1 && days <= 30 },
    { label: "31–60 days late", test: (days: number) => days > 30 && days <= 60 },
    { label: "61–90 days late", test: (days: number) => days > 60 && days <= 90 },
    { label: "Over 90 days late", test: (days: number) => days > 90 },
  ].map((b) => {
    const rows = open.filter((d) => b.test(d.dueDate ? Math.floor((today.getTime() - d.dueDate.getTime()) / 864e5) : 0));
    return { label: b.label, count: rows.length, amount: rows.reduce((n, d) => n + bal(d), 0) };
  });
  const overdue = buckets.slice(1).reduce((n, b) => n + b.amount, 0);
  const maxB = Math.max(1, ...buckets.map((b) => b.amount));
  const label = from.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const shift = (d: number) => { const x = new Date(y, m - 1 + d, 1); return `?month=${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };

  return (
    <>
      <PageHeader
        eyebrow={<><OS /> Billing</>}
        title="Dashboard"
        subtitle={`Sales, collections and GST · ${label}`}
        actions={canEdit(s.role) && profile ? <><Link href="/billing/quotes/new" className="btn-secondary">New quotation</Link><Link href="/billing/invoices/new" className="btn-primary">New invoice</Link></> : undefined}
      />
      {!profile && <SetupNotice admin={canAdmin(s.role)} />}
      <nav aria-label="Month" className="mb-5 flex gap-3 text-sm">
        <Link className="link" href={shift(-1)}>← Previous month</Link>
        <Link className="link" href={shift(1)}>Next month →</Link>
      </nav>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Invoiced" value={inr(invoiced._sum.total ?? 0, { compact: true })} hint={`${invoiced._count} invoices in ${label}`} />
        <Stat label="Collected" value={inr(collected._sum.amount ?? 0, { compact: true })} hint={`${collected._count} payments in ${label}`} />
        <Stat label="Outstanding" value={inr(outstanding, { compact: true })} hint={`${open.length} unpaid invoices, all dates`} />
        <Stat label="Overdue" value={inr(overdue, { compact: true })} hint="Past the due date" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card p-[22px]" aria-labelledby="age-h">
          <h2 id="age-h" className="text-xl">Money owed to you</h2>
          <ul className="mt-4 space-y-3">
            {buckets.map((b, i) => (
              <li key={b.label} className="grid grid-cols-[130px_1fr_90px] items-center gap-3 text-sm">
                <span className="text-ink-2">{b.label}</span>
                <span className="h-2 rounded-full bg-line"><span className="block h-2 rounded-full" style={{ width: `${(b.amount / maxB) * 100}%`, background: i === 0 ? "#4C7DFF" : i < 3 ? "#F5B544" : "#FF9A8A" }} /></span>
                <span className="text-right">{inr(b.amount, { compact: true })}</span>
              </li>
            ))}
          </ul>
          <Link href="/billing/invoices?f=overdue" className="link mt-4 inline-block text-sm">See overdue invoices →</Link>
        </section>

        <section className="card p-[22px]" aria-labelledby="gst-h">
          <h2 id="gst-h" className="text-xl">GST on sales · {label}</h2>
          <p className="mt-1 text-sm text-muted-2">From issued invoices. Use it to check your GSTR-1 and GSTR-3B.</p>
          <div className="relative mt-4 overflow-x-auto">
            <table className="w-full min-w-[320px] text-sm">
              <thead><tr className="text-left text-muted"><th className="pb-2 font-normal">Rate</th><th className="pb-2 text-right font-normal">Taxable</th><th className="pb-2 text-right font-normal">Tax</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rateRows.length ? rateRows.map((r) => (
                  <tr key={String(r.gstRate)}><td className="py-2">{Number(r.gstRate)}%</td><td className="py-2 text-right">{inr(r._sum.taxable ?? 0)}</td><td className="py-2 text-right">{inr(r._sum.tax ?? 0)}</td></tr>
                )) : <tr><td colSpan={3} className="py-3 text-muted">No invoices in {label}.</td></tr>}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
            <div><dt className="text-muted">CGST</dt><dd className="text-ink">{inr(invoiced._sum.cgst ?? 0)}</dd></div>
            <div><dt className="text-muted">SGST</dt><dd className="text-ink">{inr(invoiced._sum.sgst ?? 0)}</dd></div>
            <div><dt className="text-muted">IGST</dt><dd className="text-ink">{inr(invoiced._sum.igst ?? 0)}</dd></div>
          </dl>
        </section>
      </div>

      <section className="card mt-6 p-[22px]" aria-labelledby="rec-h">
        <h2 id="rec-h" className="text-xl">Recently updated</h2>
        {recent.length ? (
          <ul className="mt-3 divide-y divide-line">
            {recent.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link href={`/billing/docs/${d.id}`} className="text-ink hover:text-link">{d.type === "INVOICE" ? "Invoice" : "Quotation"} {d.number ?? "(draft)"}</Link>
                  <p className="truncate text-sm text-muted-2">{d.customer.name} · {date(d.issueDate)} · {inr(d.total)}</p>
                </div>
                <DocBadge doc={d} />
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No quotations or invoices yet.</p>}
      </section>
    </>
  );
}
