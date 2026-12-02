import Link from "next/link";
import type { LeadStage, Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loanLabel } from "@/lib/capital";
import { date, inr } from "@/lib/format";
import { Empty, PageHeader, STAGES, StageBadge , OS } from "@/components/ui";

export const metadata = { title: "Leads · Capital" };

const PAGE = 25;

export default async function Leads({
  searchParams,
}: { searchParams: Promise<{ q?: string; stage?: string; mine?: string; page?: string }> }) {
  const s = await requireSession({ app: "capital" });
  const sp = await searchParams;
  const stage = STAGES.find((x) => x.key === sp.stage)?.key as LeadStage | undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim();

  const where: Prisma.LeadWhereInput = {
    organizationId: s.org.id,
    ...(stage && { stage }),
    ...(sp.mine && { assignedToId: s.user.id }),
    ...(q && {
      OR: [
        { applicantName: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { businessName: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
      ],
    }),
  };
  const [leads, total] = await Promise.all([
    db.lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      include: { lender: { select: { name: true } }, assignedTo: { select: { name: true } } },
    }),
    db.lead.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (stage) u.set("stage", stage);
    if (sp.mine) u.set("mine", "1");
    u.set("page", String(p));
    return `?${u}`;
  };

  return (
    <>
      <PageHeader
        eyebrow={<><OS /> Capital</>}
        title="Leads"
        subtitle={`${total.toLocaleString("en-IN")} lead${total === 1 ? "" : "s"}`}
       
        actions={<Link href="/capital/leads/new" className="btn-primary">New lead</Link>}
      />
      <form className="card mb-5 flex flex-wrap items-end gap-3 p-[18px]" role="search">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="q">Search</label>
          <input className="input" id="q" name="q" defaultValue={q} placeholder="Name, phone, business or city" />
        </div>
        <div>
          <label className="label" htmlFor="stage">Stage</label>
          <select className="input" id="stage" name="stage" defaultValue={stage ?? ""}>
            <option value="">All stages</option>
            {STAGES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={!!sp.mine} className="h-4 w-4" /> Assigned to me
        </label>
        <button className="btn-secondary">Filter</button>
      </form>

      {leads.length ? (
        <>
        <ul className="space-y-3 sm:hidden" aria-label="Leads">
          {leads.map((l) => (
            <li key={l.id}>
              <Link href={`/capital/leads/${l.id}`} className="card card-hover block p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[17px] text-ink">{l.applicantName}</p>
                    <p className="truncate text-sm text-muted-2">{[l.businessName, l.city].filter(Boolean).join(" · ") || l.phone}</p>
                  </div>
                  <StageBadge stage={l.stage} />
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="text-sm text-muted">
                    <p>{loanLabel(l.loanType)}{l.lender ? ` · ${l.lender.name}` : ""}</p>
                    <p className="text-muted-2">{l.assignedTo?.name ?? "Unassigned"} · {date(l.createdAt)}</p>
                  </div>
                  <p className="text-xl font-light text-ink">{inr(l.amountRequested, { compact: true })}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <div className="card relative hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-soft">
              <tr>
                <th className="th">Applicant</th><th className="th">Loan</th><th className="th text-right">Amount</th>
                <th className="th">Stage</th><th className="th">Lender</th><th className="th">Owner</th><th className="th">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-soft">
                  <td className="td">
                    <Link href={`/capital/leads/${l.id}`} className="text-ink hover:text-link">{l.applicantName}</Link>
                    <span className="block text-xs text-muted-2">{[l.businessName, l.city].filter(Boolean).join(" · ") || l.phone}</span>
                  </td>
                  <td className="td">{loanLabel(l.loanType)}</td>
                  <td className="td text-right">{inr(l.amountRequested)}</td>
                  <td className="td"><StageBadge stage={l.stage} /></td>
                  <td className="td">{l.lender?.name ?? "—"}</td>
                  <td className="td">{l.assignedTo?.name ?? "—"}</td>
                  <td className="td">{date(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <Empty title={q || stage ? "No leads match these filters." : "No leads yet."}>
          <Link href="/capital/leads/new" className="link">Add a lead</Link>
        </Empty>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted">Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="btn-secondary" href={qs(page - 1)}>Previous</Link>}
            {page < pages && <Link className="btn-secondary" href={qs(page + 1)}>Next</Link>}
          </div>
        </nav>
      )}
    </>
  );
}
