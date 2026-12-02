"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { calcDoc, GST_RATES, stateName } from "@/lib/gst";
import type { ActionState } from "./action-form";
import { FormError } from "./ui";

type Customer = { id: string; name: string; stateCode: string | null; gstin: string | null };
type Item = { id: string; name: string; hsnSac: string | null; unit: string; rate: number; gstRate: number };
export type EditorLine = { description: string; hsnSac: string; qty: string; unit: string; rate: string; discountPct: string; gstRate: string };
export type EditorInitial = {
  id?: string; customerId: string; issueDate: string; dueDate: string; notes: string; lines: EditorLine[];
};

const blank = (): EditorLine => ({ description: "", hsnSac: "", qty: "1", unit: "Nos", rate: "", discountPct: "0", gstRate: "18" });
const rs = (paise: number) => (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });

export function DocEditor({
  type, customers, items, orgState, initial, action,
}: {
  type: "QUOTE" | "INVOICE";
  customers: Customer[];
  items: Item[];
  orgState: string;
  initial: EditorInitial;
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
}) {
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(action, undefined);
  const [customerId, setCustomerId] = useState(initial.customerId);
  const [issueDate, setIssueDate] = useState(initial.issueDate);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [notes, setNotes] = useState(initial.notes);
  const [lines, setLines] = useState<EditorLine[]>(initial.lines.length ? initial.lines : [blank()]);

  const customer = customers.find((c) => c.id === customerId);
  const pos = customer?.stateCode ?? orgState;
  const interState = pos !== orgState;
  const totals = useMemo(
    () => calcDoc(lines.map((l) => ({ qty: Number(l.qty) || 0, rate: Number(l.rate) || 0, discountPct: Number(l.discountPct) || 0, gstRate: Number(l.gstRate) || 0 })), interState),
    [lines, interState],
  );

  const set = (i: number, patch: Partial<EditorLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pickItem = (i: number, id: string) => {
    const it = items.find((x) => x.id === id);
    if (it) set(i, { description: it.name, hsnSac: it.hsnSac ?? "", unit: it.unit, rate: String(it.rate), gstRate: String(it.gstRate) });
  };

  const submit = (issue: boolean) => {
    const fd = new FormData();
    fd.set("payload", JSON.stringify({
      id: initial.id, type, customerId, issueDate, dueDate, notes, issue,
      lines: lines.filter((l) => l.description.trim() || l.rate).map((l) => ({ ...l, discountPct: l.discountPct || "0" })),
    }));
    startTransition(() => dispatch(fd));
  };

  const word = type === "INVOICE" ? "invoice" : "quotation";
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-6" aria-busy={pending}>
      <FormError message={state?.error} />
      <section className="card grid grid-cols-1 gap-4 p-[22px] sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="customer">Customer</label>
          <select className="input" id="customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
            <option value="">Choose a customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.gstin ? ` · ${c.gstin}` : ""}</option>)}
          </select>
          {customer && (
            <p className="mt-1.5 text-sm text-muted-2">
              Place of supply: {stateName(pos)} · {interState ? "IGST (inter-state)" : "CGST + SGST (same state)"}
            </p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="issueDate">{type === "INVOICE" ? "Invoice date" : "Quote date"}</label>
          <input className="input" id="issueDate" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="dueDate">{type === "INVOICE" ? "Due date" : "Valid until"}</label>
          <input className="input" id="dueDate" type="date" value={dueDate} min={issueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </section>

      <section className="card p-[22px]" aria-labelledby="lines-h">
        <h2 id="lines-h" className="mb-4 text-xl">Items</h2>
        <ol className="space-y-4">
          {lines.map((l, i) => {
            const c = totals.lines[i];
            return (
              <li key={i} className="rounded-[12px] border border-line bg-soft p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="text-sm text-muted">Line {i + 1}</span>
                  <div className="flex items-center gap-3">
                    {items.length > 0 && (
                      <>
                        <label className="sr-only" htmlFor={`pick-${i}`}>Fill line {i + 1} from an item</label>
                        <select className="input min-h-9 w-auto py-1 text-sm" id={`pick-${i}`} value="" onChange={(e) => pickItem(i, e.target.value)}>
                          <option value="">Fill from item…</option>
                          {items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
                        </select>
                      </>
                    )}
                    {lines.length > 1 && (
                      <button type="button" className="cursor-pointer text-sm text-bad hover:underline" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 lg:grid-cols-12">
                  <div className="col-span-2 sm:col-span-4 lg:col-span-5">
                    <label className="label" htmlFor={`d-${i}`}>Description</label>
                    <input className="input" id={`d-${i}`} value={l.description} onChange={(e) => set(i, { description: e.target.value })} required />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="label" htmlFor={`h-${i}`}>HSN/SAC</label>
                    <input className="input" id={`h-${i}`} inputMode="numeric" value={l.hsnSac} onChange={(e) => set(i, { hsnSac: e.target.value })} />
                  </div>
                  <div className="lg:col-span-1">
                    <label className="label" htmlFor={`q-${i}`}>Qty</label>
                    <input className="input" id={`q-${i}`} type="number" step="any" min="0" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} required />
                  </div>
                  <div className="lg:col-span-1">
                    <label className="label" htmlFor={`u-${i}`}>Unit</label>
                    <input className="input" id={`u-${i}`} value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="label" htmlFor={`r-${i}`}>Rate (₹)</label>
                    <input className="input" id={`r-${i}`} type="number" step="0.01" min="0" value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} required />
                  </div>
                  <div className="lg:col-span-1">
                    <label className="label" htmlFor={`disc-${i}`}>Disc %</label>
                    <input className="input" id={`disc-${i}`} type="number" step="0.01" min="0" max="100" value={l.discountPct} onChange={(e) => set(i, { discountPct: e.target.value })} />
                  </div>
                  <div className="lg:col-span-1">
                    <label className="label" htmlFor={`g-${i}`}>GST</label>
                    <select className="input" id={`g-${i}`} value={l.gstRate} onChange={(e) => set(i, { gstRate: e.target.value })}>
                      {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                    </select>
                  </div>
                </div>
                <p className="mt-3 text-right text-sm text-muted">
                  Taxable {rs(c?.taxable ?? 0)} + GST {rs(c?.tax ?? 0)} = <span className="text-ink">{rs(c?.amount ?? 0)}</span>
                </p>
              </li>
            );
          })}
        </ol>
        <button type="button" className="btn-secondary mt-4" onClick={() => setLines((ls) => [...ls, blank()])}>+ Add line</button>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <section className="card p-[22px]">
          <label className="label" htmlFor="notes">Notes for the customer (optional)</label>
          <textarea className="input min-h-28" id="notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Thank you for your business." />
        </section>
        <section className="card p-[22px]" aria-label="Totals">
          <dl className="space-y-2 text-[15px]">
            <div className="flex justify-between"><dt className="text-muted">Taxable value</dt><dd>{rs(totals.subtotal)}</dd></div>
            {interState ? (
              <div className="flex justify-between"><dt className="text-muted">IGST</dt><dd>{rs(totals.igst)}</dd></div>
            ) : (
              <>
                <div className="flex justify-between"><dt className="text-muted">CGST</dt><dd>{rs(totals.cgst)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">SGST</dt><dd>{rs(totals.sgst)}</dd></div>
              </>
            )}
            {totals.roundOff !== 0 && <div className="flex justify-between"><dt className="text-muted">Round off</dt><dd>{rs(totals.roundOff)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-3 text-xl"><dt>Total</dt><dd>{rs(totals.total)}</dd></div>
          </dl>
          <div className="mt-5 grid gap-2">
            <button type="button" className="btn-primary" disabled={pending} onClick={() => submit(true)}>
              {pending ? "Saving…" : `Save and issue ${word}`}
            </button>
            <button type="submit" className="btn-secondary" disabled={pending}>Save as draft</button>
          </div>
          <p className="mt-3 text-sm text-muted-2">Issuing gives the {word} its number. Drafts can still be edited.</p>
        </section>
      </div>
    </form>
  );
}
