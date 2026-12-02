import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { OPEN_STAGES, payout } from "@/lib/capital";
import { PageHeader, Stat, STAGES, StageBadge } from "@/components/ui";
import { date, dateTime, inr } from "@/lib/format";

export const metadata = { title: "Capital" };

export default async function CapitalDashboard() {
  const s = await requireSession({ app: "capital" });
  const org = s.org.id;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const endOfToday = new Date(new Date().setHours(23, 59, 59, 999));

  const [byStage, disbursedMonth, closed, followUps, recent] = await Promise.all([
    db.lead.groupBy({ by: ["stage"], where: { organizationId: org }, _count: true, _sum: { amountRequested: true } }),
    db.lead.findMany({
      where: { organizationId: org, stage: "DISBURSED", disbursedAt: { gte: monthStart } },
      select: { disbursedAmount: true, lender: { select: { payoutPercent: true } }, partner: { select: { payoutPercent: true } } },
    }),
    db.lead.groupBy({ by: ["stage"], where: { organizationId: org, stage: { in: ["DISBURSED", "REJECTED"] } }, _count: true }),
    db.lead.findMany({
      where: { organizationId: org, stage: { in: OPEN_STAGES }, nextFollowUpAt: { lte: endOfToday } },
      orderBy: { nextFollowUpAt: "asc" },
      take: 8,
      select: { id: true, applicantName: true, nextFollowUpAt: true, stage: true, amountRequested: true },
    }),
    db.leadActivity.findMany({
      where: { lead: { organizationId: org } },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { lead: { select: { id: true, applicantName: true } }, user: { select: { name: true } } },
    }),
  ]);

  const count = (st: string) => byStage.find((x) => x.stage === st)?._count ?? 0;
  const openCount = OPEN_STAGES.reduce((n, st) => n + count(st), 0);
  const pipelineValue = byStage.filter((x) => OPEN_STAGES.includes(x.stage)).reduce((n, x) => n + Number(x._sum.amountRequested ?? 0), 0);
  const disbursed = disbursedMonth.reduce((n, l) => n + Number(l.disbursedAmount ?? 0), 0);
  const commission = disbursedMonth.reduce((n, l) => n + payout(l.disbursedAmount, l.lender?.payoutPercent, l.partner?.payoutPercent).net, 0);
  const won = closed.find((x) => x.stage === "DISBURSED")?._count ?? 0;
  const lost = closed.find((x) => x.stage === "REJECTED")?._count ?? 0;
  const conversion = won + lost ? Math.round((won / (won + lost)) * 100) : null;
  const maxStage = Math.max(1, ...STAGES.map((st) => count(st.key)));
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  return (
    <>
      <PageHeader
        title="Capital"
        subtitle="Loan leads, lenders and partner payouts."
        actions={<Link href="/capital/leads/new" className="btn-primary">New lead</Link>}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Open leads" value={openCount.toLocaleString("en-IN")} hint={`${inr(pipelineValue, { compact: true })} requested`} />
        <Stat label="Disbursed this month" value={inr(disbursed, { compact: true })} hint={`${disbursedMonth.length} loans`} />
        <Stat label="Net commission this month" value={inr(commission, { compact: true })} hint="After partner payouts" />
        <Stat label="Conversion" value={conversion === null ? "—" : `${conversion}%`} hint="Disbursed out of closed leads" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="stage-h">
          <h2 id="stage-h" className="font-semibold">Leads by stage</h2>
          <ul className="mt-4 space-y-3">
            {STAGES.map((st) => (
              <li key={st.key}>
                <Link href={`/capital/leads?stage=${st.key}`} className="grid grid-cols-[110px_1fr_40px] items-center gap-3 text-sm hover:underline">
                  <span className="text-slate-700">{st.label}</span>
                  <span className="h-2.5 rounded-full bg-slate-100">
                    <span className="block h-2.5 rounded-full bg-brand-500" style={{ width: `${(count(st.key) / maxStage) * 100}%` }} />
                  </span>
                  <span className="text-right font-medium">{count(st.key)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5" aria-labelledby="fu-h">
          <h2 id="fu-h" className="font-semibold">Follow-ups due</h2>
          {followUps.length ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {followUps.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <Link href={`/capital/leads/${l.id}`} className="text-sm font-medium hover:underline">{l.applicantName}</Link>
                    <p className={`text-xs ${l.nextFollowUpAt! < today ? "text-rose-700" : "text-slate-500"}`}>
                      {l.nextFollowUpAt! < today ? "Overdue · " : "Today · "}{date(l.nextFollowUpAt)} · {inr(l.amountRequested, { compact: true })}
                    </p>
                  </div>
                  <StageBadge stage={l.stage} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-600">No follow-ups due today.</p>
          )}
        </section>
      </div>

      <section className="card mt-6 p-5" aria-labelledby="act-h">
        <h2 id="act-h" className="font-semibold">Recent activity</h2>
        {recent.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {recent.map((a) => (
              <li key={a.id} className="py-2.5 text-sm">
                <Link href={`/capital/leads/${a.lead.id}`} className="font-medium hover:underline">{a.lead.applicantName}</Link>
                <span className="text-slate-600"> · {a.text}</span>
                <span className="block text-xs text-slate-500">{a.user?.name ?? "System"} · {dateTime(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            No activity yet. <Link href="/capital/leads/new" className="text-brand-600 hover:underline">Add your first lead</Link>.
          </p>
        )}
      </section>
    </>
  );
}
