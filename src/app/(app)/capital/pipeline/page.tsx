import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loanLabel, OPEN_STAGES } from "@/lib/capital";
import { inr } from "@/lib/format";
import { PageHeader, STAGES , OS } from "@/components/ui";

export const metadata = { title: "Pipeline · Capital" };

export default async function Pipeline() {
  const s = await requireSession({ app: "capital" });
  const since = new Date(Date.now() - 30 * 864e5);
  const leads = await db.lead.findMany({
    where: {
      organizationId: s.org.id,
      OR: [{ stage: { in: OPEN_STAGES } }, { stage: "DISBURSED", disbursedAt: { gte: since } }],
    },
    orderBy: { updatedAt: "desc" },
    take: 500,
    select: { id: true, applicantName: true, stage: true, loanType: true, amountRequested: true, disbursedAmount: true, lender: { select: { name: true } } },
  });
  const cols = STAGES.filter((x) => x.key !== "REJECTED");
  return (
    <>
      <PageHeader
        eyebrow={<><OS /> Capital</>}
        title="Pipeline"
        subtitle="Open leads by stage, plus loans disbursed in the last 30 days."
       
        actions={<Link href="/capital/leads/new" className="btn-primary">New lead</Link>}
      />
      <div className="flex gap-4 overflow-x-auto pb-4">
        {cols.map((c) => {
          const items = leads.filter((l) => l.stage === c.key);
          const total = items.reduce((n, l) => n + Number((c.key === "DISBURSED" ? l.disbursedAmount : l.amountRequested) ?? 0), 0);
          return (
            <section key={c.key} className="w-64 shrink-0" aria-label={c.label}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 className="text-sm font-normal">{c.label} <span className="font-normal text-muted-2">{items.length}</span></h2>
                <span className="text-xs text-muted-2">{inr(total, { compact: true })}</span>
              </div>
              <ul className="space-y-2">
                {items.map((l) => (
                  <li key={l.id}>
                    <Link href={`/capital/leads/${l.id}`} className="card card-hover block p-3.5">
                      <p className="text-sm font-normal">{l.applicantName}</p>
                      <p className="mt-0.5 text-xs text-muted-2">{loanLabel(l.loanType)}{l.lender ? ` · ${l.lender.name}` : ""}</p>
                      <p className="mt-2 text-sm font-normal">{inr(c.key === "DISBURSED" ? l.disbursedAmount : l.amountRequested, { compact: true })}</p>
                    </Link>
                  </li>
                ))}
                {!items.length && <li className="rounded-[14px] border border-dashed border-line-2 p-4 text-center text-xs text-muted-2">No leads</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
