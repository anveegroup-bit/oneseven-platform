import Link from "next/link";
import { notFound } from "next/navigation";
import { canEdit, canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { methodLabel, PAYMENT_METHODS } from "@/lib/billing";
import { appUrl } from "@/lib/app-url";
import { date, dateTime, inr } from "@/lib/format";
import { InvoiceSheet } from "@/components/invoice-sheet";
import { DocBadge } from "@/components/billing-ui";
import { InfoForm } from "@/components/info-form";
import { CopyLink, PrintButton } from "@/components/client-buttons";
import { OS, PageHeader } from "@/components/ui";
import { PendingPayments } from "@/components/pending-payments";
import { convertQuote, emailDoc, issueDoc, recordPayment, setDocStatus } from "../../actions";

export default async function DocView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession({ app: "billing" });
  const doc = await db.billDoc.findFirst({
    where: { id, organizationId: s.org.id },
    include: { lines: { orderBy: { position: "asc" } }, customer: true, payments: { orderBy: { paidOn: "desc" } } },
  });
  if (!doc) notFound();
  const profile = await db.billingProfile.findUniqueOrThrow({ where: { organizationId: s.org.id } });
  const edit = canEdit(s.role), manage = canManage(s.role);
  const isInv = doc.type === "INVOICE";
  const open = isInv && (doc.status === "ISSUED" || doc.status === "PARTIAL");
  const due = Number(doc.total) - Number(doc.amountPaid);
  const payUrl = doc.payToken ? `${await appUrl()}/pay/${doc.payToken}` : null;
  const today = new Date().toISOString().slice(0, 10);
  const pending = doc.payments.filter((p) => p.status === "PENDING");
  const source = doc.sourceQuoteId ? await db.billDoc.findUnique({ where: { id: doc.sourceQuoteId }, select: { id: true, number: true } }) : null;
  const converted = doc.status === "CONVERTED" ? await db.billDoc.findFirst({ where: { sourceQuoteId: doc.id }, select: { id: true, number: true, status: true } }) : null;

  return (
    <>
      <div className="no-print">
        <PageHeader
          eyebrow={<><OS /> Billing</>}
          title={`${isInv ? "Invoice" : "Quotation"} ${doc.number ?? "(draft)"}`}
          subtitle={`${doc.customer.name} · ${inr(doc.total)}`}
          crumbs={[isInv ? { href: "/billing/invoices", label: "Invoices" } : { href: "/billing/quotes", label: "Quotations" }]}
          actions={<DocBadge doc={doc} />}
        />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <InvoiceSheet doc={doc} lines={doc.lines} customer={doc.customer} profile={profile} />
        </div>
        <aside className="no-print order-first space-y-5 lg:order-last">
          {doc.status === "DRAFT" && edit && (
            <section className="card space-y-3 p-[22px]">
              <h2 className="text-xl">Draft</h2>
              <p className="text-sm text-muted">Drafts have no number yet and can still be changed.</p>
              <form action={issueDoc}><input type="hidden" name="id" value={doc.id} /><button className="btn-primary w-full">Issue {isInv ? "invoice" : "quotation"}</button></form>
              <Link href={`/billing/docs/${doc.id}/edit`} className="btn-secondary w-full">Edit draft</Link>
            </section>
          )}

          {open && (
            <section className="card space-y-4 p-[22px]" aria-labelledby="pay-h">
              <div className="flex items-baseline justify-between">
                <h2 id="pay-h" className="text-xl">Balance due</h2>
                <p className="text-2xl font-light">{inr(due)}</p>
              </div>
              {payUrl && <CopyLink url={payUrl} />}
              {payUrl && <a href={payUrl} target="_blank" rel="noopener" className="link text-sm">Open the customer&apos;s payment page ↗</a>}
              {!profile.upiId && !profile.bankAccount && (
                <p className="text-sm text-amber-200">Add a UPI ID or bank account in Billing → Settings so customers can pay from this link.</p>
              )}
            </section>
          )}

          {pending.length > 0 && (
            <section className="rounded-[14px] border border-amber-300/30 bg-amber-400/10 p-4" aria-labelledby="pend-h">
              <h2 id="pend-h" className="text-lg text-amber-100">Payment reported by the customer</h2>
              <p className="mt-1 text-sm text-amber-200">Check your bank statement for this reference, then confirm or reject it.</p>
              <PendingPayments rows={pending.map((p) => ({ ...p, doc: { id: doc.id, number: doc.number, customer: { name: doc.customer.name } }, request: null }))} canReview={manage} />
            </section>
          )}

          {doc.status !== "DRAFT" && doc.status !== "CANCELLED" && (
            <section className="card space-y-3 p-[22px]">
              <h2 className="text-xl">Share</h2>
              {edit && (
                <InfoForm action={emailDoc} reset={false} className="space-y-2">
                  <input type="hidden" name="id" value={doc.id} />
                  <button className="btn-primary w-full" disabled={!doc.customer.email}>
                    {isInv && doc.lastReminderAt ? "Send payment reminder" : `Email to ${doc.customer.email ? "customer" : "customer (no email)"}`}
                  </button>
                  {doc.lastReminderAt && <p className="text-sm text-muted-2">Last emailed {dateTime(doc.lastReminderAt)}</p>}
                </InfoForm>
              )}
              <PrintButton />
            </section>
          )}

          {open && manage && (
            <section className="card p-[22px]" aria-labelledby="rec-h">
              <h2 id="rec-h" className="mb-3 text-xl">Record a payment</h2>
              <InfoForm action={recordPayment} className="space-y-3">
                <input type="hidden" name="docId" value={doc.id} />
                <div><label className="label" htmlFor="amount">Amount (₹)</label><input className="input" id="amount" name="amount" type="number" step="0.01" min="0.01" max={due} defaultValue={due} required /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="method">Method</label>
                    <select className="input" id="method" name="method" defaultValue="UPI">{PAYMENT_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></div>
                  <div><label className="label" htmlFor="paidOn">Date</label><input className="input" id="paidOn" name="paidOn" type="date" defaultValue={today} max={today} required /></div>
                </div>
                <div><label className="label" htmlFor="reference">UTR / reference</label><input className="input" id="reference" name="reference" placeholder="e.g. 412345678901" /></div>
                <button className="btn-primary w-full">Record payment</button>
              </InfoForm>
            </section>
          )}

          {!isInv && edit && (doc.status === "ISSUED" || doc.status === "ACCEPTED") && (
            <section className="card space-y-3 p-[22px]">
              <h2 className="text-xl">Quotation</h2>
              {doc.status === "ISSUED" && manage && (
                <form action={setDocStatus}><input type="hidden" name="id" value={doc.id} /><input type="hidden" name="to" value="ACCEPTED" /><button className="btn-secondary w-full">Mark as accepted</button></form>
              )}
              <form action={convertQuote}><input type="hidden" name="id" value={doc.id} /><button className="btn-primary w-full">Convert to invoice</button></form>
            </section>
          )}
          {converted && <p className="text-sm text-muted">Invoiced as <Link className="link" href={`/billing/docs/${converted.id}`}>{converted.number ?? "a draft invoice"}</Link>.</p>}
          {source && <p className="text-sm text-muted">Created from quotation <Link className="link" href={`/billing/docs/${source.id}`}>{source.number}</Link>.</p>}

          {isInv && doc.payments.length > 0 && (
            <section className="card p-[22px]" aria-labelledby="hist-h">
              <h2 id="hist-h" className="mb-3 text-xl">Payments</h2>
              <ul className="divide-y divide-line text-sm">
                {doc.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-ink">{methodLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}</p>
                      <p className="text-muted-2">{date(p.paidOn)}{p.status !== "CONFIRMED" && <span className={p.status === "PENDING" ? "text-amber-300" : "text-bad"}> · {p.status === "PENDING" ? "awaiting confirmation" : "rejected"}</span>}</p>
                    </div>
                    <span className={p.status === "CONFIRMED" ? "text-ink" : "text-muted-2 line-through"}>{inr(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {manage && doc.status !== "CANCELLED" && doc.status !== "PAID" && doc.status !== "CONVERTED" && Number(doc.amountPaid) === 0 && (
            <form action={setDocStatus} className="text-center">
              <input type="hidden" name="id" value={doc.id} /><input type="hidden" name="to" value="CANCELLED" />
              <button className="cursor-pointer text-sm text-bad hover:underline">Cancel this {isInv ? "invoice" : "quotation"}</button>
            </form>
          )}
        </aside>
      </div>
    </>
  );
}
