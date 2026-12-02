import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { payout } from "@/lib/capital";
import { date, inr } from "@/lib/format";
import { Empty, PageHeader, Stat , OS } from "@/components/ui";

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
        eyebrow={<><OS /> Capital</>}
        title="Payouts"
        subtitle={`Commission from lenders and payouts to partners · ${label}`}
       
        actions={<><Link className="btn-secondary" href={shift(-1)}>Previous month</Link><Link className="btn-secondary" href={shift(1)}>Next month</Link></>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Due from lenders" value={inr(sum("gross"))} hint={`${rows.length} disbursed loans`} />
        <Stat label="Due to partners" value={inr(sum("partner"))} />
        <Stat label="Net commission" value={inr(sum("net"))} />
      </div>
      {rows.length ? (
        <>
        <ul className="space-y-3 sm:hidden" aria-label="Disbursed loans">
          {rows.map(({ l, p }) => (
            <li key={l.id} className="card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <Link className="truncate text-[17px] text-ink hover:text-link" href={`/capital/leads/${l.id}`}>{l.applicantName}</Link>
                <span className="text-xl font-light text-ink">{inr(p.net)}</span>
              </div>
              <p className="text-sm text-muted-2">{inr(l.disbursedAmount)} disbursed on {date(l.disbursedAt)}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">From {l.lender?.name ?? "lender"}</dt><dd className="text-right text-ink-2">{inr(p.gross)}</dd>
                <dt className="text-muted">To {l.partner?.name ?? "partner"}</dt><dd className="text-right text-ink-2">−{inr(p.partner)}</dd>
              </dl>
            </li>
          ))}
        </ul>
        <div className="card relative hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-soft">
              <tr><th className="th">Applicant</th><th className="th">Disbursed on</th><th className="th">Lender</th><th className="th">Partner</th><th className="th text-right">Amount</th><th className="th text-right">From lender</th><th className="th text-right">To partner</th><th className="th text-right">Net</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ l, p }) => (
                <tr key={l.id}>
                  <td className="td"><Link className="text-ink hover:text-link" href={`/capital/leads/${l.id}`}>{l.applicantName}</Link></td>
                  <td className="td">{date(l.disbursedAt)}</td>
                  <td className="td">{l.lender?.name ?? "—"}</td>
                  <td className="td">{l.partner?.name ?? "—"}</td>
                  <td className="td text-right">{inr(l.disbursedAmount)}</td>
                  <td className="td text-right">{inr(p.gross)}</td>
                  <td className="td text-right">{inr(p.partner)}</td>
                  <td className="td text-right font-normal">{inr(p.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <Empty title={`No loans disbursed in ${label}.`} />
      )}
      <p className="mt-3 text-xs text-muted-2">Payouts are calculated as a percentage of the disbursed amount, using each lender&apos;s and partner&apos;s current rate. Amounts exclude GST.</p>
    </>
  );
}
