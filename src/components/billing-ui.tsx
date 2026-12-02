import Link from "next/link";
import { displayStatus } from "@/lib/billing";
import type { BillDoc } from "@prisma/client";

export function DocBadge({ doc }: { doc: Pick<BillDoc, "type" | "status" | "dueDate"> }) {
  const s = displayStatus(doc);
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-[rgba(127,140,170,0.08)] px-3 py-1 text-[13px] whitespace-nowrap text-ink">
      <i aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: s.dot }} />
      {s.label}
    </span>
  );
}

export function SetupNotice({ admin }: { admin: boolean }) {
  return (
    <div role="status" className="mb-6 rounded-[14px] border border-focus/40 bg-blue/15 p-5">
      <p className="text-lg text-ink">Add your business details to start billing</p>
      <p className="mt-1 text-[15px] text-muted">
        Invoices need your legal name, state and GSTIN. Add a UPI ID too, so customers can pay by scanning a QR code.
      </p>
      {admin ? (
        <Link href="/billing/settings" className="btn-primary mt-4">Add business details</Link>
      ) : (
        <p className="mt-3 text-sm text-muted-2">Ask an owner or admin to add them.</p>
      )}
    </div>
  );
}
