import { notFound } from "next/navigation";
import { canEdit, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { leadFormOptions } from "@/lib/capital-data";
import { DOC_LABELS, loanLabel, NEXT_STAGES, payout } from "@/lib/capital";
import { date, dateTime, inr } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { LeadFields } from "@/components/lead-fields";
import { StageChanger } from "@/components/stage-changer";
import { PageHeader, StageBadge } from "@/components/ui";
import { addNote, changeStage, setDocStatus, updateLead } from "../../actions";

const DOC_STATUS = [
  { key: "PENDING", label: "Pending", cls: "text-slate-600" },
  { key: "RECEIVED", label: "Received", cls: "text-amber-700" },
  { key: "VERIFIED", label: "Verified", cls: "text-emerald-700" },
] as const;

export default async function LeadDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession({ app: "capital" });
  const lead = await db.lead.findFirst({
    where: { id, organizationId: s.org.id },
    include: {
      lender: true,
      partner: true,
      assignedTo: { select: { name: true } },
      documents: { orderBy: { kind: "asc" } },
      activities: { orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } } },
    },
  });
  if (!lead) notFound();
  const editable = canEdit(s.role);
  const opts = editable ? await leadFormOptions(s.org.id) : null;
  const verified = lead.documents.filter((d) => d.status === "VERIFIED").length;
  const p = payout(lead.disbursedAmount ?? lead.sanctionedAmount ?? lead.amountRequested, lead.lender?.payoutPercent, lead.partner?.payoutPercent);

  return (
    <>
      <PageHeader
        title={lead.applicantName}
        subtitle={`${loanLabel(lead.loanType)} · ${inr(lead.amountRequested)} requested`}
        crumbs={[{ href: "/capital", label: "Capital" }, { href: "/capital/leads", label: "Leads" }]}
        actions={<StageBadge stage={lead.stage} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="card p-5" aria-labelledby="sum-h">
            <h2 id="sum-h" className="font-semibold">Summary</h2>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {[
                ["Phone", lead.phone],
                ["Email", lead.email],
                ["City", lead.city],
                ["Business", lead.businessName],
                ["Monthly income", lead.monthlyIncome ? inr(lead.monthlyIncome) : null],
                ["Source", lead.source],
                ["Lender", lead.lender?.name],
                ["Partner", lead.partner?.name],
                ["Assigned to", lead.assignedTo?.name],
                ["Sanctioned", lead.sanctionedAmount ? inr(lead.sanctionedAmount) : null],
                ["Disbursed", lead.disbursedAmount ? `${inr(lead.disbursedAmount)} on ${date(lead.disbursedAt)}` : null],
                ["Next follow-up", lead.nextFollowUpAt ? date(lead.nextFollowUpAt) : null],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-medium text-slate-900">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {lead.rejectionReason && (
              <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">Rejected: {lead.rejectionReason}</p>
            )}
            {editable && opts && (
              <details className="mt-5 border-t border-slate-100 pt-4">
                <summary className="cursor-pointer text-sm font-medium text-brand-600">Edit details</summary>
                <ActionForm action={updateLead} resetOnSuccess={false} className="mt-4 space-y-4">
                  <input type="hidden" name="id" value={lead.id} />
                  <LeadFields {...opts} d={lead} currentUserId={s.user.id} />
                  <button className="btn-primary">Save changes</button>
                </ActionForm>
              </details>
            )}
          </section>

          <section className="card p-5" aria-labelledby="doc-h">
            <div className="flex items-center justify-between">
              <h2 id="doc-h" className="font-semibold">Documents</h2>
              <span className="text-sm text-slate-600">{verified} of {lead.documents.length} verified</span>
            </div>
            <ul className="mt-3 divide-y divide-slate-100">
              {lead.documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-sm">{DOC_LABELS[d.kind] ?? d.kind}</span>
                  {editable ? (
                    <form action={setDocStatus} className="flex gap-1" aria-label={`Status of ${DOC_LABELS[d.kind] ?? d.kind}`}>
                      <input type="hidden" name="docId" value={d.id} />
                      {DOC_STATUS.map((st) => (
                        <button
                          key={st.key}
                          name="status"
                          value={st.key}
                          aria-pressed={d.status === st.key}
                          className={`rounded-md border px-2.5 py-1 text-xs ${
                            d.status === st.key ? "border-brand-500 bg-brand-50 font-medium text-brand-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </form>
                  ) : (
                    <span className={`text-sm ${DOC_STATUS.find((x) => x.key === d.status)!.cls}`}>
                      {DOC_STATUS.find((x) => x.key === d.status)!.label}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5" aria-labelledby="act-h">
            <h2 id="act-h" className="font-semibold">Activity</h2>
            {editable && (
              <ActionForm action={addNote} className="mt-3 space-y-2">
                <input type="hidden" name="id" value={lead.id} />
                <label className="sr-only" htmlFor="text">Note</label>
                <textarea className="input" id="text" name="text" rows={2} maxLength={2000} placeholder="Add a note or log a call" />
                <div className="flex flex-wrap items-center gap-3">
                  <button className="btn-primary" name="kind" value="note">Add note</button>
                  <button className="btn-secondary" name="kind" value="call">Log call</button>
                </div>
              </ActionForm>
            )}
            <ol className="mt-4 space-y-3">
              {lead.activities.map((a) => (
                <li key={a.id} className="border-l-2 border-slate-200 pl-3 text-sm">
                  <p className="text-slate-800">
                    {a.kind === "call" && <span className="mr-1 font-medium">Call:</span>}
                    {a.text}
                  </p>
                  <p className="text-xs text-slate-500">{a.user?.name ?? "System"} · {dateTime(a.createdAt)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          {editable && (
            <section className="card p-5" aria-labelledby="stage-h">
              <h2 id="stage-h" className="mb-3 font-semibold">Stage</h2>
              <StageChanger
                leadId={lead.id}
                next={NEXT_STAGES[lead.stage]}
                sanctioned={lead.sanctionedAmount ? Number(lead.sanctionedAmount) : null}
                action={changeStage}
              />
            </section>
          )}
          <section className="card p-5" aria-labelledby="pay-h">
            <h2 id="pay-h" className="font-semibold">Commission {lead.stage === "DISBURSED" ? "" : "(estimate)"}</h2>
            {lead.lender ? (
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-slate-600">From {lead.lender.name} ({Number(lead.lender.payoutPercent)}%)</dt><dd>{inr(p.gross)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">To partner{lead.partner ? ` (${Number(lead.partner.payoutPercent)}%)` : ""}</dt><dd>−{inr(p.partner)}</dd></div>
                <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold"><dt>Net</dt><dd>{inr(p.net)}</dd></div>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-slate-600">Choose a lender to see the commission.</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
