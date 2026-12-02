import { db } from "@/lib/db";
import { qrSvg } from "@/lib/qr";
import { toPaise, upiLink } from "@/lib/gst";
import { InvoiceSheet } from "@/components/invoice-sheet";
import { PayPanel } from "@/components/pay-panel";
import { PrintButton } from "@/components/client-buttons";

export const metadata = { title: "Pay invoice", robots: { index: false } };

export default async function PayInvoice({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const doc = await db.billDoc.findUnique({ where: { payToken: token }, include: { lines: { orderBy: { position: "asc" } }, customer: true } });
  const profile = doc ? await db.billingProfile.findUnique({ where: { organizationId: doc.organizationId } }) : null;
  if (!doc || !profile || doc.type !== "INVOICE") {
    return <p className="card p-8 text-center text-lg">This payment link isn&apos;t valid. Please contact the business that sent it.</p>;
  }
  const duePaise = toPaise(String(doc.total)) - toPaise(String(doc.amountPaid));
  const open = doc.status === "ISSUED" || doc.status === "PARTIAL";
  const upiHref = open && profile.upiId ? upiLink({ vpa: profile.upiId, name: profile.legalName, amountPaise: duePaise, note: `Invoice ${doc.number}` }) : null;
  const qr = upiHref ? await qrSvg(upiHref) : null;
  return (
    <>
    <div className="no-print mb-5">
      <p className="eyebrow">Invoice from {profile.legalName}</p>
      <h1 className="mt-1 text-[clamp(26px,3vw,36px)]">Invoice {doc.number}</h1>
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
      <div className="min-w-0 space-y-4">
        <InvoiceSheet doc={doc} lines={doc.lines} customer={doc.customer} profile={profile} />
        <div className="no-print max-w-xs"><PrintButton label="Download / print invoice" /></div>
      </div>
      <aside className="no-print order-first lg:order-last">
        {open ? (
          <PayPanel profile={profile} amountDue={duePaise / 100} upiHref={upiHref} qr={qr} token={token} kind="invoice" defaultName={doc.customer.name} />
        ) : (
          <p role="status" className="card p-[22px] text-lg">{doc.status === "PAID" ? "This invoice is fully paid. Thank you!" : "This invoice is not open for payment."}</p>
        )}
      </aside>
    </div>
    </>
  );
}
