import Link from "next/link";
import type { BillDocType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { date, inr } from "@/lib/format";
import { DocBadge } from "./billing-ui";
import { Empty } from "./ui";

const FILTERS: Record<BillDocType, { key: string; label: string; where: Prisma.BillDocWhereInput }[]> = {
  INVOICE: [
    { key: "", label: "All", where: {} },
    { key: "unpaid", label: "Unpaid", where: { status: { in: ["ISSUED", "PARTIAL"] } } },
    { key: "overdue", label: "Overdue", where: { status: { in: ["ISSUED", "PARTIAL"] }, dueDate: { lt: new Date(new Date().setHours(0, 0, 0, 0)) } } },
    { key: "paid", label: "Paid", where: { status: "PAID" } },
    { key: "draft", label: "Drafts", where: { status: "DRAFT" } },
  ],
  QUOTE: [
    { key: "", label: "All", where: {} },
    { key: "open", label: "Open", where: { status: { in: ["ISSUED", "ACCEPTED"] } } },
    { key: "converted", label: "Invoiced", where: { status: "CONVERTED" } },
    { key: "draft", label: "Drafts", where: { status: "DRAFT" } },
  ],
};

export async function DocList({ orgId, type, filter, base }: { orgId: string; type: BillDocType; filter?: string; base: string }) {
  const f = FILTERS[type].find((x) => x.key === (filter ?? "")) ?? FILTERS[type][0];
  const docs = await db.billDoc.findMany({
    where: { organizationId: orgId, type, ...f.where },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    include: { customer: { select: { name: true } } },
  });
  return (
    <>
      <nav aria-label="Filter" className="mb-5 flex flex-wrap gap-2">
        {FILTERS[type].map((x) => (
          <Link
            key={x.key}
            href={x.key ? `${base}?f=${x.key}` : base}
            aria-current={x.key === f.key ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${x.key === f.key ? "border-focus bg-blue/20 text-ink" : "border-line text-muted hover:text-ink"}`}
          >
            {x.label}
          </Link>
        ))}
      </nav>
      {docs.length === 0 ? (
        <Empty title={`No ${type === "INVOICE" ? "invoices" : "quotations"} here yet.`} />
      ) : (
        <>
          <ul className="space-y-3 sm:hidden">
            {docs.map((d) => (
              <li key={d.id}>
                <Link href={`/billing/docs/${d.id}`} className="card card-hover block p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[17px] text-ink">{d.customer.name}</p>
                      <p className="text-sm text-muted-2">{d.number ?? "Draft"} · {date(d.issueDate)}</p>
                    </div>
                    <DocBadge doc={d} />
                  </div>
                  <p className="mt-2 text-right text-xl font-light text-ink">{inr(d.total)}</p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="card relative hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-line bg-soft">
                <tr>
                  <th className="th">Number</th><th className="th">Customer</th><th className="th">Date</th>
                  <th className="th">{type === "INVOICE" ? "Due" : "Valid until"}</th><th className="th text-right">Total</th>
                  {type === "INVOICE" && <th className="th text-right">Balance</th>}<th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-soft">
                    <td className="td"><Link className="text-ink hover:text-link" href={`/billing/docs/${d.id}`}>{d.number ?? "Draft"}</Link></td>
                    <td className="td">{d.customer.name}</td>
                    <td className="td">{date(d.issueDate)}</td>
                    <td className="td">{date(d.dueDate)}</td>
                    <td className="td text-right">{inr(d.total)}</td>
                    {type === "INVOICE" && <td className="td text-right">{d.status === "CANCELLED" || d.status === "DRAFT" ? "—" : inr(Number(d.total) - Number(d.amountPaid))}</td>}
                    <td className="td"><DocBadge doc={d} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
