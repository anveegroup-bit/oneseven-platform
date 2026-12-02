import "server-only";
import type { BillDoc, BillDocType, Prisma } from "@prisma/client";
import { db } from "./db";
import { financialYear, toPaise } from "./gst";

type Tx = Prisma.TransactionClient;

/** Next document number, e.g. INV/2026-27/0007. Numbers restart every financial year. */
export async function nextNumber(tx: Tx, orgId: string, type: BillDocType, prefix: string, date: Date) {
  const fy = financialYear(date);
  const series = `${type}:${fy}`;
  const c = await tx.counter.upsert({
    where: { organizationId_series: { organizationId: orgId, series } },
    create: { organizationId: orgId, series, next: 2 },
    update: { next: { increment: 1 } },
  });
  const n = c.next - 1;
  return `${prefix}/${fy}/${String(n).padStart(4, "0")}`;
}

/** Re-derive amountPaid and status of an invoice from its confirmed payments. */
export async function refreshInvoice(tx: Tx, docId: string) {
  const doc = await tx.billDoc.findUniqueOrThrow({ where: { id: docId } });
  if (doc.type !== "INVOICE" || doc.status === "DRAFT" || doc.status === "CANCELLED") return;
  const agg = await tx.payment.aggregate({ where: { docId, status: "CONFIRMED" }, _sum: { amount: true } });
  const paid = toPaise(String(agg._sum.amount ?? 0));
  const total = toPaise(String(doc.total));
  const status = paid >= total ? "PAID" : paid > 0 ? "PARTIAL" : "ISSUED";
  await tx.billDoc.update({ where: { id: docId }, data: { amountPaid: paid / 100, status } });
}

/** Status shown to people: adds "Overdue" for unpaid invoices past their due date. */
export function displayStatus(d: Pick<BillDoc, "type" | "status" | "dueDate">): { label: string; dot: string } {
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  if (d.type === "INVOICE" && (d.status === "ISSUED" || d.status === "PARTIAL") && d.dueDate && d.dueDate < today) {
    return { label: d.status === "PARTIAL" ? "Overdue · part paid" : "Overdue", dot: "#FF9A8A" };
  }
  const map: Record<string, { label: string; dot: string }> = {
    DRAFT: { label: "Draft", dot: "#9AA7BC" },
    ISSUED: { label: d.type === "QUOTE" ? "Sent" : "Unpaid", dot: "#82A8FF" },
    PARTIAL: { label: "Part paid", dot: "#F5B544" },
    PAID: { label: "Paid", dot: "#4FD1A5" },
    ACCEPTED: { label: "Accepted", dot: "#2DD4BF" },
    CONVERTED: { label: "Invoiced", dot: "#4FD1A5" },
    CANCELLED: { label: "Cancelled", dot: "#7F8CA3" },
  };
  return map[d.status];
}

export async function billingProfile(orgId: string) {
  return db.billingProfile.findUnique({ where: { organizationId: orgId } });
}

export const PAYMENT_METHODS = [
  { key: "UPI", label: "UPI" },
  { key: "BANK_TRANSFER", label: "Bank transfer (NEFT/RTGS/IMPS)" },
  { key: "CASH", label: "Cash" },
  { key: "CHEQUE", label: "Cheque" },
  { key: "CARD", label: "Card" },
  { key: "OTHER", label: "Other" },
] as const;
export const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.key === m)?.label ?? m;
