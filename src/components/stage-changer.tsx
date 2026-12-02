"use client";

import { useState } from "react";
import { useFormAction } from "./action-form";
import type { LeadStage } from "@prisma/client";
import { FormError, STAGES } from "./ui";
import type { ActionState } from "./action-form";

export function StageChanger({
  leadId, next, sanctioned, action,
}: {
  leadId: string;
  next: LeadStage[];
  sanctioned: number | null;
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useFormAction(action);
  const [stage, setStage] = useState<LeadStage | "">(next[0] ?? "");
  if (!next.length) return <p className="text-sm text-slate-600">This lead is closed.</p>;
  return (
    <form onSubmit={formAction} className="space-y-3">
      <FormError message={state?.error} />
      <input type="hidden" name="id" value={leadId} />
      <div>
        <label className="label" htmlFor="stage">Move to</label>
        <select className="input" id="stage" name="stage" value={stage} onChange={(e) => setStage(e.target.value as LeadStage)}>
          {next.map((k) => <option key={k} value={k}>{STAGES.find((x) => x.key === k)!.label}</option>)}
        </select>
      </div>
      {stage === "SANCTIONED" && (
        <div>
          <label className="label" htmlFor="sanctionedAmount">Sanctioned amount (₹)</label>
          <input className="input" id="sanctionedAmount" name="sanctionedAmount" type="number" min="1" required />
        </div>
      )}
      {stage === "DISBURSED" && (
        <div>
          <label className="label" htmlFor="disbursedAmount">Disbursed amount (₹)</label>
          <input className="input" id="disbursedAmount" name="disbursedAmount" type="number" min="1" required defaultValue={sanctioned ?? ""} />
        </div>
      )}
      {stage === "REJECTED" && (
        <div>
          <label className="label" htmlFor="rejectionReason">Reason</label>
          <input className="input" id="rejectionReason" name="rejectionReason" required placeholder="e.g. Low CIBIL score" />
        </div>
      )}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Update stage"}</button>
    </form>
  );
}
