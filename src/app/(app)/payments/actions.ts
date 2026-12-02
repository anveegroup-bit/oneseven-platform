"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, canManage, requireSession } from "@/lib/auth";
import { refreshInvoice } from "@/lib/billing";
import { newToken } from "@/lib/tokens";
import { sendMail } from "@/lib/mailer";
import { appUrl } from "@/lib/app-url";
import { inr } from "@/lib/format";
import type { ActionState } from "@/components/action-form";

/** Payments can be reviewed from the Payments app or from an invoice in Billing. */
async function ctx() {
  const s = await requireSession();
  if (!s.appKeys.includes("payments") && !s.appKeys.includes("billing")) throw new Error("Not available.");
  if (!canManage(s.role)) throw new Error("Only managers, admins and owners can confirm payments.");
  return s;
}

export async function reviewPayment(fd: FormData) {
  const s = await ctx();
  const id = String(fd.get("paymentId"));
  const decision = fd.get("decision") === "confirm" ? "CONFIRMED" : "REJECTED";
  const p = await db.payment.findFirst({ where: { id, organizationId: s.org.id, status: "PENDING" }, include: { doc: true } });
  if (!p) return;
  if (decision === "CONFIRMED" && p.doc) {
    const due = Number(p.doc.total) - Number(p.doc.amountPaid);
    if (Number(p.amount) > due + 0.001) throw new Error(`This is more than the ${inr(due)} still due on the invoice.`);
  }
  await db.$transaction(async (tx) => {
    await tx.payment.update({ where: { id }, data: { status: decision, reviewedById: s.user.id } });
    if (p.docId) await refreshInvoice(tx, p.docId);
    if (p.requestId && decision === "CONFIRMED") await tx.paymentRequest.update({ where: { id: p.requestId }, data: { status: "PAID" } });
  });
  await audit(s, decision === "CONFIRMED" ? "payment.confirm" : "payment.reject", "payment", id, { amount: Number(p.amount), reference: p.reference });
  revalidatePath("/payments", "layout");
  if (p.docId) revalidatePath(`/billing/docs/${p.docId}`);
}

const requestSchema = z.object({
  payerName: z.string().trim().min(2, "Enter who is paying."),
  payerEmail: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null),
  amount: z.coerce.number().positive("Enter the amount.").max(1e9),
  purpose: z.string().trim().min(2, "Say what the payment is for.").max(80),
});

export async function createRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await requireSession({ app: "payments" });
    if (!canManage(s.role)) return { error: "Only managers, admins and owners can request payments." };
    const profile = await db.billingProfile.findUnique({ where: { organizationId: s.org.id } });
    if (!profile?.upiId && !profile?.bankAccount) return { error: "Add a UPI ID or bank account in Billing → Settings first." };
    const p = requestSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const r = await db.paymentRequest.create({ data: { ...p.data, organizationId: s.org.id, token: newToken(), createdById: s.user.id } });
    const link = `${await appUrl()}/pay/r/${r.token}`;
    if (r.payerEmail) {
      await sendMail(r.payerEmail, `Payment request from ${profile.legalName}: ${inr(r.amount)}`,
        `Dear ${r.payerName},\n\n${profile.legalName} has requested ${inr(r.amount)} for: ${r.purpose}.\n\nPay by UPI or bank transfer here:\n${link}\n\nRegards,\n${profile.legalName}`);
    }
    await audit(s, "request.create", "paymentRequest", r.id, { amount: p.data.amount });
    revalidatePath("/payments/requests");
    return { ok: Date.now(), info: r.payerEmail ? `Request emailed to ${r.payerEmail}.` : "Request created. Copy its link below." };
  } catch (e) { return { error: e instanceof Error ? e.message : "Something went wrong." }; }
}

export async function cancelRequest(fd: FormData) {
  const s = await requireSession({ app: "payments" });
  if (!canManage(s.role)) return;
  await db.paymentRequest.updateMany({ where: { id: String(fd.get("id")), organizationId: s.org.id, status: "OPEN" }, data: { status: "CANCELLED" } });
  revalidatePath("/payments/requests");
}
