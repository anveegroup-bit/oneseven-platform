import { notFound } from "next/navigation";
import { canEdit, canManage, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { leadFormOptions } from "@/lib/capital-data";
import { DOC_LABELS, loanLabel, NEXT_STAGES, payout } from "@/lib/capital";
import { date, dateTime, inr } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { LeadFields } from "@/components/lead-fields";
import { StageChanger } from "@/components/stage-changer";
import { DocUpload } from "@/components/doc-upload";
import { humanSize } from "@/lib/files";
import { PageHeader, StageBadge , OS } from "@/components/ui";
import { addNote, changeStage, deleteDocFile, setDocStatus, updateLead, uploadDocFile } from "../../actions";

const DOC_STATUS = [
  { key: "PENDING", label: "Pending", cls: "text-muted" },
  { key: "RECEIVED", label: "Received", cls: "text-amber-300" },
  { key: "VERIFIED", label: "Verified", cls: "text-ok" },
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
      documents: { orderBy: { kind: "asc" }, include: { files: { orderBy: { createdAt: "asc" }, include: { uploadedBy: { select: { name: true } } } } } },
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
        eyebrow={<><OS /> Capital</>}
        title={lead.applicantName}
        subtitle={`${loanLabel(lead.loanType)} · ${inr(lead.amountRequested)} requested`}
        crumbs={[{ href: "/capital", label: "Capital" }, { href: "/capital/leads", label: "Leads" }]}
        actions={<StageBadge stage={lead.stage} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-[22px]" aria-labelledby="sum-h">
            <h2 id="sum-h" className="text-xl text-ink">Summary</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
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
                  <dt className="text-muted-2">{k}</dt>
                  <dd className="font-normal text-ink">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {lead.rejectionReason && (
              <p className="mt-4 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">Rejected: {lead.rejectionReason}</p>
            )}
            {editable && opts && (
              <details className="mt-5 border-t border-line pt-4">
                <summary className="cursor-pointer text-sm font-normal text-link">Edit details</summary>
                <ActionForm action={updateLead} resetOnSuccess={false} className="mt-4 space-y-4">
                  <input type="hidden" name="id" value={lead.id} />
                  <LeadFields {...opts} d={lead} currentUserId={s.user.id} />
                  <button className="btn-primary">Save changes</button>
                </ActionForm>
              </details>
            )}
          </section>

          <section className="card p-[22px]" aria-labelledby="doc-h">
            <div className="flex items-center justify-between">
              <h2 id="doc-h" className="text-xl text-ink">Documents</h2>
              <span className="text-sm text-muted">{verified} of {lead.documents.length} verified</span>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {lead.documents.map((d) => {
                const label = DOC_LABELS[d.kind] ?? d.kind;
                return (
                <li key={d.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[15px] text-ink">{label}</span>
                  {editable ? (
                    <form action={setDocStatus} className="flex gap-1" aria-label={`Status of ${label}`}>
                      <input type="hidden" name="docId" value={d.id} />
                      {DOC_STATUS.map((st) => (
                        <button
                          key={st.key}
                          name="status"
                          value={st.key}
                          aria-pressed={d.status === st.key}
                          className={`min-h-8 cursor-pointer rounded-full border px-3 py-1 text-[13px] ${
                            d.status === st.key ? "border-focus bg-blue/20 text-ink" : "border-line text-muted hover:border-line-2 hover:text-ink"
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
                  </div>
                  {d.files.length > 0 && (
                    <ul className="mt-2 space-y-1.5" aria-label={`Files for ${label}`}>
                      {d.files.map((f) => (
                        <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-soft px-3 py-2 text-[13px]">
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#82A8FF" strokeWidth="1.6" strokeLinejoin="round"><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></svg>
                          <a href={`/api/files/${f.id}`} target="_blank" rel="noopener" className="link max-w-[260px] truncate">{f.filename}</a>
                          <span className="text-muted-2">{humanSize(f.size)} · {f.uploadedBy?.name ?? "Unknown"} · {date(f.createdAt)}</span>
                          <span className="ml-auto flex gap-3">
                            <a href={`/api/files/${f.id}?download=1`} className="link">Download</a>
                            {editable && (canManage(s.role) || f.uploadedById === s.user.id) && (
                              <form action={deleteDocFile}>
                                <input type="hidden" name="fileId" value={f.id} />
                                <button className="cursor-pointer text-bad hover:underline" aria-label={`Delete ${f.filename}`}>Delete</button>
                              </form>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {editable && <div className="mt-2"><DocUpload docId={d.id} label={label} action={uploadDocFile} /></div>}
                </li>
                );
              })}
            </ul>
          </section>

          <section className="card p-[22px]" aria-labelledby="act-h">
            <h2 id="act-h" className="text-xl text-ink">Activity</h2>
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
                <li key={a.id} className="border-l-2 border-line pl-3.5 text-[15px]">
                  <p className="text-ink">
                    {a.kind === "call" && <span className="mr-1 font-normal">Call:</span>}
                    {a.text}
                  </p>
                  <p className="text-xs text-muted-2">{a.user?.name ?? "System"} · {dateTime(a.createdAt)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="order-first space-y-6 lg:order-last">
          {editable && (
            <section className="card p-[22px]" aria-labelledby="stage-h">
              <h2 id="stage-h" className="mb-3 text-xl text-ink">Stage</h2>
              <StageChanger
                leadId={lead.id}
                next={NEXT_STAGES[lead.stage]}
                sanctioned={lead.sanctionedAmount ? Number(lead.sanctionedAmount) : null}
                action={changeStage}
              />
            </section>
          )}
          <section className="card p-[22px]" aria-labelledby="pay-h">
            <h2 id="pay-h" className="text-xl text-ink">Commission {lead.stage === "DISBURSED" ? "" : "(estimate)"}</h2>
            {lead.lender ? (
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted">From {lead.lender.name} ({Number(lead.lender.payoutPercent)}%)</dt><dd>{inr(p.gross)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">To partner{lead.partner ? ` (${Number(lead.partner.payoutPercent)}%)` : ""}</dt><dd>−{inr(p.partner)}</dd></div>
                <div className="flex justify-between border-t border-line pt-2 font-normal"><dt>Net</dt><dd>{inr(p.net)}</dd></div>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-muted">Choose a lender to see the commission.</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
