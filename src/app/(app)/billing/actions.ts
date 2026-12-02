"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, canAdmin, canEdit, canManage, requireSession, type SessionCtx } from "@/lib/auth";
import { calcDoc, GST_RATES, GST_STATES, isValidGstin, toPaise, UPI_RE } from "@/lib/gst";
import { nextNumber, refreshInvoice } from "@/lib/billing";
import { newToken } from "@/lib/tokens";
import { sendMail } from "@/lib/mailer";
import { appUrl } from "@/lib/app-url";
import { inr, date } from "@/lib/format";
import type { ActionState } from "@/components/action-form";

const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Something went wrong." });
const opt = z.string().trim().optional().transform((v) => (v ? v : null));
const optEmail = z.string().trim().email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null);
const stateCode = z.string().refine((v) => GST_STATES.some((s) => s.code === v), "Choose a state.");
const optGstin = z.string().trim().toUpperCase().optional().transform((v) => v || null)
  .refine((v) => v === null || isValidGstin(v), "That GSTIN doesn't look right. Check all 15 characters.");

async function ctx(level: "edit" | "manage" | "admin" = "edit"): Promise<SessionCtx> {
  const s = await requireSession({ app: "billing" });
  const ok = level === "admin" ? canAdmin(s.role) : level === "manage" ? canManage(s.role) : canEdit(s.role);
  if (!ok) throw new Error("Your role cannot make this change.");
  return s;
}

// ───────────── Billing profile (your business details) ─────────────

const profileSchema = z.object({
  legalName: z.string().trim().min(2, "Enter your business's legal name."),
  gstin: optGstin,
  stateCode,
  address: opt, city: opt, pincode: z.string().trim().regex(/^\d{6}$/, "PIN code is 6 digits.").optional().or(z.literal("")).transform((v) => v || null),
  email: optEmail, phone: opt,
  invoicePrefix: z.string().trim().regex(/^[A-Z0-9-]{1,8}$/i, "Use up to 8 letters, numbers or dashes.").transform((v) => v.toUpperCase()),
  quotePrefix: z.string().trim().regex(/^[A-Z0-9-]{1,8}$/i, "Use up to 8 letters, numbers or dashes.").transform((v) => v.toUpperCase()),
  upiId: z.string().trim().optional().transform((v) => v || null).refine((v) => v === null || UPI_RE.test(v), "Enter a UPI ID like business@okhdfcbank."),
  bankName: opt, bankAccount: opt,
  bankIfsc: z.string().trim().toUpperCase().optional().transform((v) => v || null).refine((v) => v === null || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "IFSC is 11 characters, like HDFC0001234."),
  terms: opt,
});

export async function saveProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx("admin");
    const p = profileSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    if (p.data.gstin && p.data.gstin.slice(0, 2) !== p.data.stateCode) return { error: "The GSTIN's first two digits must match your state." };
    await db.billingProfile.upsert({ where: { organizationId: s.org.id }, create: { ...p.data, organizationId: s.org.id }, update: p.data });
    await audit(s, "billing.profile", "billingProfile", s.org.id);
    revalidatePath("/billing", "layout");
    return { ok: Date.now(), info: "Business details saved." };
  } catch (e) { return fail(e); }
}

// ───────────── Customers & items ─────────────

const customerSchema = z.object({
  name: z.string().trim().min(2, "Enter the customer's name."),
  gstin: optGstin,
  stateCode: z.string().optional().transform((v) => v || null).refine((v) => v === null || GST_STATES.some((s) => s.code === v), "Choose a state."),
  email: optEmail, phone: opt, address: opt, city: opt,
});

export async function saveCustomer(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx();
    const p = customerSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const d = { ...p.data, stateCode: p.data.stateCode ?? p.data.gstin?.slice(0, 2) ?? null };
    if (d.gstin && d.stateCode !== d.gstin.slice(0, 2)) return { error: "The GSTIN's first two digits must match the customer's state." };
    const id = fd.get("id") ? String(fd.get("id")) : null;
    if (id) {
      const r = await db.customer.updateMany({ where: { id, organizationId: s.org.id }, data: d });
      if (!r.count) return { error: "Customer not found." };
    } else {
      await db.customer.create({ data: { ...d, organizationId: s.org.id } });
    }
    revalidatePath("/billing/customers");
    return { ok: Date.now(), info: id ? "Customer updated." : `${d.name} added.` };
  } catch (e) { return fail(e); }
}

const itemSchema = z.object({
  name: z.string().trim().min(2, "Enter the item name."),
  hsnSac: z.string().trim().optional().transform((v) => v || null).refine((v) => v === null || /^\d{4,8}$/.test(v), "HSN/SAC is 4 to 8 digits."),
  unit: z.string().trim().min(1).max(10).default("Nos"),
  rate: z.coerce.number().min(0, "Rate can't be negative.").max(1e10),
  gstRate: z.coerce.number().refine((v) => GST_RATES.includes(v), "Choose a GST rate."),
});

export async function saveItem(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx();
    const p = itemSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    await db.item.create({ data: { ...p.data, organizationId: s.org.id } });
    revalidatePath("/billing/items");
    return { ok: Date.now(), info: `${p.data.name} added.` };
  } catch (e) { return fail(e); }
}

export async function toggleItem(fd: FormData) {
  const s = await ctx();
  const it = await db.item.findFirst({ where: { id: String(fd.get("id")), organizationId: s.org.id } });
  if (it) await db.item.update({ where: { id: it.id }, data: { active: !it.active } });
  revalidatePath("/billing/items");
}

// ───────────── Quotes & invoices ─────────────

const lineSchema = z.object({
  description: z.string().trim().min(1, "Every line needs a description.").max(300),
  hsnSac: z.string().trim().max(8).optional().transform((v) => v || null),
  qty: z.coerce.number().positive("Quantity must be more than zero.").max(1e7),
  unit: z.string().trim().max(10).default("Nos"),
  rate: z.coerce.number().min(0, "Rate can't be negative.").max(1e10),
  discountPct: z.coerce.number().min(0).max(100).default(0),
  gstRate: z.coerce.number().refine((v) => GST_RATES.includes(v), "Choose a GST rate for every line."),
});

const docSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["QUOTE", "INVOICE"]),
  customerId: z.string().min(1, "Choose a customer."),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date."),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => v || null),
  notes: z.string().trim().max(2000).optional().transform((v) => v || null),
  lines: z.array(lineSchema).min(1, "Add at least one line.").max(200),
  issue: z.boolean().default(false),
});

export async function saveDoc(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const s = await ctx();
    let raw: unknown;
    try { raw = JSON.parse(String(fd.get("payload"))); } catch { return { error: "Something went wrong reading the form." }; }
    const p = docSchema.safeParse(raw);
    if (!p.success) return { error: p.error.issues[0].message };
    const d = p.data;
    const profile = await db.billingProfile.findUnique({ where: { organizationId: s.org.id } });
    if (!profile) return { error: "Add your business details in Billing → Settings first." };
    const customer = await db.customer.findFirst({ where: { id: d.customerId, organizationId: s.org.id } });
    if (!customer) return { error: "Customer not found." };
    if (d.dueDate && d.dueDate < d.issueDate) return { error: "The due date can't be before the issue date." };
    const placeOfSupply = customer.stateCode ?? profile.stateCode;
    const interState = placeOfSupply !== profile.stateCode;
    const t = calcDoc(d.lines, interState);
    const money = {
      subtotal: t.subtotal / 100, cgst: t.cgst / 100, sgst: t.sgst / 100, igst: t.igst / 100,
      roundOff: t.roundOff / 100, total: t.total / 100,
    };
    const lines = d.lines.map((l, i) => ({
      position: i, description: l.description, hsnSac: l.hsnSac, qty: l.qty, unit: l.unit, rate: l.rate,
      discountPct: l.discountPct, gstRate: l.gstRate,
      taxable: t.lines[i].taxable / 100, tax: t.lines[i].tax / 100, amount: t.lines[i].amount / 100,
    }));
    const issueDate = new Date(d.issueDate + "T00:00:00");
    const base = {
      customerId: customer.id, issueDate, dueDate: d.dueDate ? new Date(d.dueDate + "T00:00:00") : null,
      placeOfSupply, interState, notes: d.notes, ...money,
    };
    id = await db.$transaction(async (tx) => {
      let docId: string;
      if (d.id) {
        const existing = await tx.billDoc.findFirst({ where: { id: d.id, organizationId: s.org.id } });
        if (!existing) throw new Error("Document not found.");
        if (existing.status !== "DRAFT") throw new Error("Only drafts can be edited. Cancel it and create a new one instead.");
        await tx.billLine.deleteMany({ where: { docId: d.id } });
        await tx.billDoc.update({ where: { id: d.id }, data: { ...base, lines: { create: lines } } });
        docId = d.id;
      } else {
        const created = await tx.billDoc.create({
          data: { ...base, organizationId: s.org.id, type: d.type, createdById: s.user.id, lines: { create: lines } },
        });
        docId = created.id;
      }
      if (d.issue) await issueInTx(tx, s.org.id, docId, profile);
      return docId;
    });
    await audit(s, d.id ? "bill.update" : "bill.create", "billDoc", id, { type: d.type, issued: d.issue });
  } catch (e) { return fail(e); }
  redirect(`/billing/docs/${id}`);
}

async function issueInTx(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  orgId: string, docId: string, profile: { invoicePrefix: string; quotePrefix: string },
) {
  const doc = await tx.billDoc.findFirstOrThrow({ where: { id: docId, organizationId: orgId } });
  if (doc.status !== "DRAFT") throw new Error("This document has already been issued.");
  const number = await nextNumber(tx, orgId, doc.type, doc.type === "INVOICE" ? profile.invoicePrefix : profile.quotePrefix, doc.issueDate);
  await tx.billDoc.update({
    where: { id: docId },
    data: { number, status: "ISSUED", payToken: doc.type === "INVOICE" ? newToken() : null },
  });
}

export async function issueDoc(fd: FormData) {
  const s = await ctx();
  const id = String(fd.get("id"));
  const profile = await db.billingProfile.findUniqueOrThrow({ where: { organizationId: s.org.id } });
  await db.$transaction((tx) => issueInTx(tx, s.org.id, id, profile));
  await audit(s, "bill.issue", "billDoc", id);
  revalidatePath(`/billing/docs/${id}`);
}

export async function setDocStatus(fd: FormData) {
  const s = await ctx("manage");
  const id = String(fd.get("id"));
  const to = String(fd.get("to"));
  const doc = await db.billDoc.findFirst({ where: { id, organizationId: s.org.id } });
  if (!doc) return;
  if (to === "CANCELLED") {
    if (doc.status === "PAID" || doc.status === "CONVERTED") throw new Error("Paid or converted documents can't be cancelled.");
    const paid = await db.payment.count({ where: { docId: id, status: "CONFIRMED" } });
    if (paid) throw new Error("This invoice has payments. Remove them before cancelling.");
    await db.billDoc.update({ where: { id }, data: { status: "CANCELLED", payToken: null } });
  } else if (to === "ACCEPTED" && doc.type === "QUOTE" && doc.status === "ISSUED") {
    await db.billDoc.update({ where: { id }, data: { status: "ACCEPTED" } });
  } else return;
  await audit(s, `bill.${to.toLowerCase()}`, "billDoc", id);
  revalidatePath(`/billing/docs/${id}`);
}

export async function convertQuote(fd: FormData) {
  const s = await ctx();
  const q = await db.billDoc.findFirst({ where: { id: String(fd.get("id")), organizationId: s.org.id, type: "QUOTE" }, include: { lines: true } });
  if (!q || !["ISSUED", "ACCEPTED"].includes(q.status)) throw new Error("Only sent or accepted quotes can be invoiced.");
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const inv = await db.$transaction(async (tx) => {
    const created = await tx.billDoc.create({
      data: {
        organizationId: s.org.id, type: "INVOICE", customerId: q.customerId, issueDate: today,
        dueDate: new Date(today.getTime() + 15 * 864e5), placeOfSupply: q.placeOfSupply, interState: q.interState,
        subtotal: q.subtotal, cgst: q.cgst, sgst: q.sgst, igst: q.igst, roundOff: q.roundOff, total: q.total,
        notes: q.notes, sourceQuoteId: q.id, createdById: s.user.id,
        lines: { create: q.lines.map((l) => ({ position: l.position, description: l.description, hsnSac: l.hsnSac, qty: l.qty, unit: l.unit, rate: l.rate, discountPct: l.discountPct, gstRate: l.gstRate, taxable: l.taxable, tax: l.tax, amount: l.amount })) },
      },
    });
    await tx.billDoc.update({ where: { id: q.id }, data: { status: "CONVERTED" } });
    return created;
  });
  await audit(s, "bill.convert", "billDoc", inv.id, { from: q.number });
  redirect(`/billing/docs/${inv.id}`);
}

// ───────────── Payments against invoices ─────────────

const paymentSchema = z.object({
  docId: z.string(),
  amount: z.coerce.number().positive("Enter the amount received."),
  method: z.enum(["UPI", "BANK_TRANSFER", "CASH", "CHEQUE", "CARD", "OTHER"]),
  reference: opt,
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the payment date."),
  note: opt,
});

export async function recordPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx("manage");
    const p = paymentSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const doc = await db.billDoc.findFirst({ where: { id: p.data.docId, organizationId: s.org.id, type: "INVOICE" } });
    if (!doc || !["ISSUED", "PARTIAL"].includes(doc.status)) return { error: "Payments can only be recorded on unpaid issued invoices." };
    const due = toPaise(String(doc.total)) - toPaise(String(doc.amountPaid));
    if (toPaise(p.data.amount) > due) return { error: `That's more than the ${inr(due / 100)} still due.` };
    if (p.data.method === "UPI" && !p.data.reference) return { error: "Enter the UPI transaction reference (UTR)." };
    await db.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          organizationId: s.org.id, docId: doc.id, amount: p.data.amount, method: p.data.method, reference: p.data.reference,
          paidOn: new Date(p.data.paidOn + "T00:00:00"), note: p.data.note, status: "CONFIRMED", recordedById: s.user.id,
        },
      });
      await refreshInvoice(tx, doc.id);
    });
    await audit(s, "payment.record", "billDoc", doc.id, { amount: p.data.amount, method: p.data.method });
    revalidatePath(`/billing/docs/${doc.id}`);
    return { ok: Date.now(), info: `Payment of ${inr(p.data.amount)} recorded.` };
  } catch (e) { return fail(e); }
}

// ───────────── Email to the customer ─────────────

export async function emailDoc(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx();
    const doc = await db.billDoc.findFirst({ where: { id: String(fd.get("id")), organizationId: s.org.id }, include: { customer: true } });
    if (!doc || doc.status === "DRAFT" || doc.status === "CANCELLED") return { error: "Issue the document before emailing it." };
    if (!doc.customer.email) return { error: "Add an email address for this customer first." };
    const profile = await db.billingProfile.findUniqueOrThrow({ where: { organizationId: s.org.id } });
    const base = await appUrl();
    const due = Number(doc.total) - Number(doc.amountPaid);
    const isInvoice = doc.type === "INVOICE";
    const reminder = isInvoice && !!doc.lastReminderAt;
    const subject = isInvoice
      ? `${reminder ? "Reminder: " : ""}Invoice ${doc.number} from ${profile.legalName} – ${inr(due)} ${reminder ? "due" : ""}`.trim()
      : `Quotation ${doc.number} from ${profile.legalName}`;
    const lines = [
      `Dear ${doc.customer.name},`,
      "",
      isInvoice
        ? `${reminder ? "This is a friendly reminder that invoice" : "Please find invoice"} ${doc.number} dated ${date(doc.issueDate)} for ${inr(Number(doc.total))}${doc.dueDate ? `, due on ${date(doc.dueDate)}` : ""}.${Number(doc.amountPaid) > 0 ? ` Amount still due: ${inr(due)}.` : ""}`
        : `Please find our quotation ${doc.number} dated ${date(doc.issueDate)} for ${inr(Number(doc.total))}.`,
      "",
      isInvoice && doc.payToken ? `View and pay online (UPI or bank transfer):\n${base}/pay/${doc.payToken}` : "",
      "",
      `Regards,\n${profile.legalName}${profile.phone ? `\n${profile.phone}` : ""}`,
    ];
    await sendMail(doc.customer.email, subject, lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n"));
    if (isInvoice) await db.billDoc.update({ where: { id: doc.id }, data: { lastReminderAt: new Date() } });
    await audit(s, reminder ? "bill.remind" : "bill.email", "billDoc", doc.id);
    revalidatePath(`/billing/docs/${doc.id}`);
    return { ok: Date.now(), info: `Emailed to ${doc.customer.email}.` };
  } catch (e) { return fail(e); }
}
