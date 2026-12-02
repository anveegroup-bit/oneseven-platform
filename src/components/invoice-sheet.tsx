import type { BillDoc, BillingProfile, BillLine, Customer } from "@prisma/client";
import { rupeesInWords, stateName, toPaise } from "@/lib/gst";
import { date } from "@/lib/format";

const rs = (v: unknown) => Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The invoice or quotation as a white "paper" document, for screen and print. */
export function InvoiceSheet({
  doc, lines, customer, profile,
}: { doc: BillDoc; lines: BillLine[]; customer: Customer; profile: BillingProfile }) {
  const title = doc.type === "INVOICE" ? (profile.gstin ? "Tax Invoice" : "Invoice") : "Quotation";
  const due = toPaise(String(doc.total)) - toPaise(String(doc.amountPaid));
  return (
    <article className="invoice-sheet overflow-hidden rounded-[14px] bg-white text-[#0A1220] shadow-[0_8px_28px_rgba(0,0,0,0.35)] print:rounded-none print:shadow-none" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-6 border-b border-[#E3E8F0] p-6 sm:p-8">
        <div>
          <p className="text-xl font-normal">{profile.legalName}</p>
          <p className="mt-1 text-sm leading-relaxed text-[#4A5568]">
            {[profile.address, [profile.city, profile.pincode].filter(Boolean).join(" "), stateName(profile.stateCode)].filter(Boolean).join(", ")}
            {profile.gstin && <><br />GSTIN: {profile.gstin}</>}
            {(profile.email || profile.phone) && <><br />{[profile.email, profile.phone].filter(Boolean).join(" · ")}</>}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-[13px] tracking-[2px] text-[#0348EA] uppercase">{title}</p>
          <p className="mt-1 text-2xl font-light">{doc.number ?? "Draft"}</p>
          <p className="mt-1 text-sm text-[#4A5568]">
            Date: {date(doc.issueDate)}
            {doc.dueDate && <><br />{doc.type === "INVOICE" ? "Due" : "Valid until"}: {date(doc.dueDate)}</>}
          </p>
        </div>
      </div>
      <div className="grid gap-6 border-b border-[#E3E8F0] p-6 sm:grid-cols-2 sm:p-8">
        <div>
          <p className="text-xs tracking-[1.2px] text-[#5B6B82] uppercase">Bill to</p>
          <p className="mt-1 text-lg">{customer.name}</p>
          <p className="text-sm leading-relaxed text-[#4A5568]">
            {[customer.address, customer.city].filter(Boolean).join(", ")}
            {customer.gstin && <><br />GSTIN: {customer.gstin}</>}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs tracking-[1.2px] text-[#5B6B82] uppercase">Place of supply</p>
          <p className="mt-1">{stateName(doc.placeOfSupply)} ({doc.placeOfSupply})</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-[#F4F6FA] text-left text-xs tracking-[1px] text-[#5B6B82] uppercase">
            <tr>
              <th className="px-4 py-2.5 font-normal sm:pl-8">#</th><th className="px-4 py-2.5 font-normal">Item</th>
              <th className="px-4 py-2.5 font-normal">HSN/SAC</th><th className="px-4 py-2.5 text-right font-normal">Qty</th>
              <th className="px-4 py-2.5 text-right font-normal">Rate</th><th className="px-4 py-2.5 text-right font-normal">Taxable</th>
              <th className="px-4 py-2.5 text-right font-normal">GST</th><th className="px-4 py-2.5 text-right font-normal sm:pr-8">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E8F0]">
            {lines.map((l, i) => (
              <tr key={l.id}>
                <td className="px-4 py-3 align-top sm:pl-8">{i + 1}</td>
                <td className="px-4 py-3 align-top">{l.description}{Number(l.discountPct) > 0 && <span className="block text-xs text-[#5B6B82]">{Number(l.discountPct)}% discount</span>}</td>
                <td className="px-4 py-3 align-top">{l.hsnSac ?? "—"}</td>
                <td className="px-4 py-3 text-right align-top">{Number(l.qty)} {l.unit}</td>
                <td className="px-4 py-3 text-right align-top">{rs(l.rate)}</td>
                <td className="px-4 py-3 text-right align-top">{rs(l.taxable)}</td>
                <td className="px-4 py-3 text-right align-top">{Number(l.gstRate)}%</td>
                <td className="px-4 py-3 text-right align-top sm:pr-8">{rs(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-6 border-t border-[#E3E8F0] p-6 sm:grid-cols-[1fr_300px] sm:p-8">
        <div className="text-sm text-[#4A5568]">
          <p className="text-xs tracking-[1.2px] text-[#5B6B82] uppercase">Amount in words</p>
          <p className="mt-1 text-[#0A1220]">{rupeesInWords(toPaise(String(doc.total)))}</p>
          {doc.notes && <p className="mt-4 whitespace-pre-line">{doc.notes}</p>}
          {profile.terms && <p className="mt-4 whitespace-pre-line text-xs">{profile.terms}</p>}
          {doc.type === "INVOICE" && (profile.bankAccount || profile.upiId) && (
            <p className="mt-4 text-xs leading-relaxed">
              {profile.bankAccount && <>Bank: {profile.bankName} · A/c {profile.bankAccount} · IFSC {profile.bankIfsc}<br /></>}
              {profile.upiId && <>UPI: {profile.upiId}</>}
            </p>
          )}
        </div>
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between"><dt>Taxable value</dt><dd>₹{rs(doc.subtotal)}</dd></div>
          {doc.interState ? (
            <div className="flex justify-between"><dt>IGST</dt><dd>₹{rs(doc.igst)}</dd></div>
          ) : (
            <>
              <div className="flex justify-between"><dt>CGST</dt><dd>₹{rs(doc.cgst)}</dd></div>
              <div className="flex justify-between"><dt>SGST</dt><dd>₹{rs(doc.sgst)}</dd></div>
            </>
          )}
          {Number(doc.roundOff) !== 0 && <div className="flex justify-between"><dt>Round off</dt><dd>₹{rs(doc.roundOff)}</dd></div>}
          <div className="flex justify-between border-t border-[#E3E8F0] pt-2 text-lg"><dt>Total</dt><dd>₹{rs(doc.total)}</dd></div>
          {doc.type === "INVOICE" && Number(doc.amountPaid) > 0 && (
            <>
              <div className="flex justify-between text-[#0F7B5F]"><dt>Paid</dt><dd>−₹{rs(doc.amountPaid)}</dd></div>
              <div className="flex justify-between"><dt>Balance due</dt><dd>₹{rs(due / 100)}</dd></div>
            </>
          )}
        </dl>
      </div>
    </article>
  );
}
