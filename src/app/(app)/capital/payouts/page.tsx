import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { payout } from "@/lib/capital";
import { date, inr } from "@/lib/format";
import { Empty, PageHeader, Stat } from "@/components/ui";

export const metadata = { title: "Payouts · Capital" };

export default async function Payouts({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const s = await requireSession({ app: "capital" });
  const { month } = await searchParams;
  const now = new Date();
  const [y, m] = /^\d{4}-\d{2}$/.test(month ?? "") ? month!.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const from = new Date(y, m - 1, 1), to = new Date(y, m, 1);

  const leads = await db.lead.findMany({
    where: { organizationId: s.org.id, stage: "DISBURSED", disbursedAt: { gte: from, lt: to } },
    orderBy: { disbursedAt: "desc" },
    include: { lender: true, partner: true },
  });
  const rows = leads.map((l) => ({ l, p: payout(l.disbursedAmount, l.lender?.payoutPercent, l.partner?.payoutPercent) }));
  const sum = (k: "gross" | "partner" | "net") => rows.reduce((n, r) => n + r.p[k], 0);
  const label = from.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const shift = (d: number) => {
    const x = new Date(y, m - 1 + d, 1);
    return `?month=${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
  };

  return (
    <>
      <PageHeader
        title="Payouts"
        subtitle={`Commission from lenders and payouts to partners · ${label}`}
        crumbs={[{ href: "/capital", label: "Capital" }]}
        actions={<><Link className="btn-secondary" href={shift(-1)}>Previous month</Link><Link className="btn-secondary" href={shift(1)}>Next month</Link></>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Due from lenders" value={inr(sum("gross"))} hint={`${rows.length} disbursed loans`} />
        <Stat label="Due to partners" value={inr(sum("partner"))} />
        <Stat label="Net commission" value={inr(sum("net"))} />
      </div>
      {rows.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr><th className="th">Applicant</th><th className="th">Disbursed on</th><th className="th">Lender</th><th className="th">Partner</th><th className="th text-right">Amount</th><th className="th text-right">From lender</th><th className="th text-right">To partner</th><th className="th text-right">Net</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ l, p }) => (
                <tr key={l.id}>
                  <td className="td"><Link className="font-medium hover:underline" href={`/capital/leads/${l.id}`}>{l.applicantName}</Link></td>
                  <td className="td">{date(l.disbursedAt)}</td>
                  <td className="td">{l.lender?.name ?? "—"}</td>
                  <td className="td">{l.partner?.name ?? "—"}</td>
                  <td className="td text-right">{inr(l.disbursedAmount)}</td>
                  <td className="td text-right">{inr(p.gross)}</td>
                  <td className="td text-right">{inr(p.partner)}</td>
                  <td className="td text-right font-medium">{inr(p.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={`No loans disbursed in ${label}.`} />
      )}
      <p className="mt-3 text-xs text-slate-500">Payouts are calculated as a percentage of the disbursed amount, using each lender&apos;s and partner&apos;s current rate. Amounts exclude GST.</p>
    </>
  );
}
