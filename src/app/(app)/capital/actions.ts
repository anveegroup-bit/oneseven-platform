"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { LeadStage } from "@prisma/client";
import { db } from "@/lib/db";
import { audit, canEdit, canManage, requireSession } from "@/lib/auth";
import { DOCS_FOR, NEXT_STAGES } from "@/lib/capital";
import type { ActionState } from "@/components/action-form";

const ctx = async (manage = false) => {
  const s = await requireSession({ app: "capital" });
  if (!canEdit(s.role) || (manage && !canManage(s.role))) {
    throw new Error("Your role cannot make this change.");
  }
  return s;
};

const opt = z.string().trim().optional().transform((v) => (v ? v : null));
const money = z.coerce.number({ message: "Enter an amount." }).positive("Amount must be more than zero.").max(1e11);
const optMoney = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? Number(v) : null))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0), "Enter a valid amount.");
const LOAN = z.enum(["BUSINESS", "PERSONAL", "HOME", "LAP", "VEHICLE", "GOLD", "EDUCATION", "WORKING_CAPITAL"]);

const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Something went wrong." });

/** Make sure referenced lender/partner/user belong to this organisation. */
async function checkRefs(orgId: string, r: { lenderId?: string | null; partnerId?: string | null; assignedToId?: string | null }) {
  if (r.lenderId && !(await db.lender.findFirst({ where: { id: r.lenderId, organizationId: orgId } }))) throw new Error("Unknown lender.");
  if (r.partnerId && !(await db.partner.findFirst({ where: { id: r.partnerId, organizationId: orgId } }))) throw new Error("Unknown partner.");
  if (r.assignedToId && !(await db.membership.findFirst({ where: { userId: r.assignedToId, organizationId: orgId } }))) throw new Error("Unknown team member.");
}

// ───────────── Leads ─────────────

const leadSchema = z.object({
  applicantName: z.string().trim().min(2, "Enter the applicant's name."),
  phone: z.string().trim().regex(/^[0-9+()\s-]{10,20}$/, "Enter a valid phone number."),
  email: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null),
  city: opt,
  businessName: opt,
  loanType: LOAN,
  amountRequested: money,
  monthlyIncome: optMoney,
  source: opt,
  lenderId: opt,
  partnerId: opt,
  assignedToId: opt,
  nextFollowUpAt: z.string().optional().transform((v) => (v ? new Date(v) : null)),
});

export async function createLead(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const s = await ctx();
    const p = leadSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    await checkRefs(s.org.id, p.data);
    const lead = await db.lead.create({
      data: {
        ...p.data,
        organizationId: s.org.id,
        assignedToId: p.data.assignedToId ?? s.user.id,
        documents: { create: DOCS_FOR[p.data.loanType].map((kind) => ({ kind })) },
        activities: { create: { userId: s.user.id, kind: "stage", text: "Lead created" } },
      },
    });
    await audit(s, "lead.create", "lead", lead.id);
    id = lead.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/capital/leads/${id}`);
}

export async function updateLead(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx();
    const id = String(fd.get("id"));
    const p = leadSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    await checkRefs(s.org.id, p.data);
    const res = await db.lead.updateMany({ where: { id, organizationId: s.org.id }, data: p.data });
    if (!res.count) return { error: "Lead not found." };
    await audit(s, "lead.update", "lead", id);
    revalidatePath(`/capital/leads/${id}`);
    return { ok: Date.now() };
  } catch (e) {
    return fail(e);
  }
}

const stageSchema = z.object({
  id: z.string(),
  stage: z.enum(["NEW", "CONTACTED", "DOCS_PENDING", "LOGGED_IN", "SANCTIONED", "DISBURSED", "REJECTED"]),
  sanctionedAmount: optMoney,
  disbursedAmount: optMoney,
  rejectionReason: opt,
});

export async function changeStage(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx();
    const p = stageSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const { id, stage } = p.data;
    const lead = await db.lead.findFirst({ where: { id, organizationId: s.org.id } });
    if (!lead) return { error: "Lead not found." };
    if (!NEXT_STAGES[lead.stage].includes(stage)) return { error: "That stage change isn't allowed." };

    const data: Record<string, unknown> = { stage };
    let note = `Stage changed to ${stage.replace("_", " ").toLowerCase()}`;
    if (stage === "LOGGED_IN" && !lead.lenderId) return { error: "Choose a lender before logging in the file." };
    if (stage === "SANCTIONED") {
      if (!p.data.sanctionedAmount) return { error: "Enter the sanctioned amount." };
      data.sanctionedAmount = p.data.sanctionedAmount;
      note += ` · ₹${p.data.sanctionedAmount.toLocaleString("en-IN")}`;
    }
    if (stage === "DISBURSED") {
      const amt = p.data.disbursedAmount ?? Number(lead.sanctionedAmount ?? 0);
      if (!amt) return { error: "Enter the disbursed amount." };
      data.disbursedAmount = amt;
      data.disbursedAt = new Date();
      note += ` · ₹${amt.toLocaleString("en-IN")}`;
    }
    if (stage === "REJECTED") {
      if (!p.data.rejectionReason) return { error: "Enter a reason for rejection." };
      data.rejectionReason = p.data.rejectionReason;
      note += ` · ${p.data.rejectionReason}`;
    }
    await db.$transaction([
      db.lead.update({ where: { id }, data }),
      db.leadActivity.create({ data: { leadId: id, userId: s.user.id, kind: "stage", text: note } }),
    ]);
    await audit(s, "lead.stage", "lead", id, { from: lead.stage, to: stage as LeadStage });
    revalidatePath("/capital", "layout");
    return { ok: Date.now() };
  } catch (e) {
    return fail(e);
  }
}

export async function addNote(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx();
    const id = String(fd.get("id"));
    const text = String(fd.get("text") ?? "").trim();
    const kind = fd.get("kind") === "call" ? "call" : "note";
    if (!text) return { error: "Write a note first." };
    if (text.length > 2000) return { error: "Keep notes under 2,000 characters." };
    const lead = await db.lead.findFirst({ where: { id, organizationId: s.org.id }, select: { id: true } });
    if (!lead) return { error: "Lead not found." };
    await db.leadActivity.create({ data: { leadId: id, userId: s.user.id, kind, text } });
    revalidatePath(`/capital/leads/${id}`);
    return { ok: Date.now() };
  } catch (e) {
    return fail(e);
  }
}

export async function setDocStatus(fd: FormData) {
  const s = await ctx();
  const docId = String(fd.get("docId"));
  const status = z.enum(["PENDING", "RECEIVED", "VERIFIED"]).parse(fd.get("status"));
  const doc = await db.leadDocument.findFirst({ where: { id: docId, lead: { organizationId: s.org.id } } });
  if (!doc) return;
  await db.leadDocument.update({ where: { id: docId }, data: { status } });
  revalidatePath(`/capital/leads/${doc.leadId}`);
}

// ───────────── Lenders & partners ─────────────

const pct = z.coerce.number().min(0, "Percentage can't be negative.").max(10, "Percentage looks too high (max 10%).");

const lenderSchema = z.object({
  name: z.string().trim().min(2, "Enter the lender's name."),
  type: z.enum(["BANK", "NBFC", "FINTECH", "HFC"]),
  payoutPercent: pct,
  contactName: opt,
  contactPhone: opt,
  contactEmail: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null),
});

export async function createLender(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx(true);
    const p = lenderSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const products = fd.getAll("products").map(String).filter((x) => LOAN.safeParse(x).success) as z.infer<typeof LOAN>[];
    const l = await db.lender.create({ data: { ...p.data, products, organizationId: s.org.id } });
    await audit(s, "lender.create", "lender", l.id);
    revalidatePath("/capital/lenders");
    return { ok: Date.now() };
  } catch (e) {
    return fail(e);
  }
}

const partnerSchema = z.object({
  name: z.string().trim().min(2, "Enter the partner's name."),
  phone: opt,
  email: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null),
  city: opt,
  payoutPercent: pct,
});

export async function createPartner(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await ctx(true);
    const p = partnerSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const x = await db.partner.create({ data: { ...p.data, organizationId: s.org.id } });
    await audit(s, "partner.create", "partner", x.id);
    revalidatePath("/capital/partners");
    return { ok: Date.now() };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleActive(fd: FormData) {
  const s = await ctx(true);
  const id = String(fd.get("id"));
  const kind = fd.get("kind");
  if (kind === "lender") {
    const l = await db.lender.findFirst({ where: { id, organizationId: s.org.id } });
    if (l) await db.lender.update({ where: { id }, data: { active: !l.active } });
    revalidatePath("/capital/lenders");
  } else {
    const p = await db.partner.findFirst({ where: { id, organizationId: s.org.id } });
    if (p) await db.partner.update({ where: { id }, data: { active: !p.active } });
    revalidatePath("/capital/partners");
  }
}

// ───────────── Document files ─────────────

export async function uploadDocFile(_: ActionState, fd: FormData): Promise<ActionState> {
  const { randomUUID } = await import("node:crypto");
  const { putObject } = await import("@/lib/storage");
  const { MAX_UPLOAD_BYTES, cleanFilename, detectType } = await import("@/lib/files");
  const { DOC_LABELS } = await import("@/lib/capital");
  try {
    const s = await ctx();
    const docId = String(fd.get("docId"));
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
    if (file.size > MAX_UPLOAD_BYTES) return { error: "Files can be up to 10 MB." };
    const doc = await db.leadDocument.findFirst({ where: { id: docId, lead: { organizationId: s.org.id } } });
    if (!doc) return { error: "Document not found." };
    const buf = Buffer.from(await file.arrayBuffer());
    const type = detectType(buf);
    if (!type) return { error: "Upload a PDF, JPG, PNG or WebP file." };
    const key = `${s.org.id}/${doc.leadId}/${randomUUID()}.${type.ext}`;
    await putObject(key, buf);
    const filename = cleanFilename(file.name, type.ext);
    await db.$transaction([
      db.documentFile.create({
        data: { organizationId: s.org.id, documentId: doc.id, filename, mimeType: type.mime, size: buf.length, storageKey: key, uploadedById: s.user.id },
      }),
      ...(doc.status === "PENDING" ? [db.leadDocument.update({ where: { id: doc.id }, data: { status: "RECEIVED" } })] : []),
      db.leadActivity.create({
        data: { leadId: doc.leadId, userId: s.user.id, kind: "note", text: `Uploaded ${DOC_LABELS[doc.kind] ?? doc.kind}: ${filename}` },
      }),
    ]);
    await audit(s, "document.upload", "lead", doc.leadId, { kind: doc.kind, filename });
    revalidatePath(`/capital/leads/${doc.leadId}`);
    return { ok: Date.now() };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteDocFile(fd: FormData) {
  const { deleteObject } = await import("@/lib/storage");
  const s = await ctx();
  const id = String(fd.get("fileId"));
  const f = await db.documentFile.findFirst({ where: { id, organizationId: s.org.id }, include: { document: true } });
  if (!f) return;
  if (f.uploadedById !== s.user.id && !canManage(s.role)) throw new Error("Only the uploader or a manager can delete this file.");
  await db.documentFile.delete({ where: { id } });
  await deleteObject(f.storageKey);
  await db.leadActivity.create({ data: { leadId: f.document.leadId, userId: s.user.id, kind: "note", text: `Deleted file ${f.filename}` } });
  await audit(s, "document.delete", "lead", f.document.leadId, { filename: f.filename });
  revalidatePath(`/capital/leads/${f.document.leadId}`);
}
