import type { LeadStage, LoanType } from "@prisma/client";

export const LOAN_TYPES: { key: LoanType; label: string }[] = [
  { key: "BUSINESS", label: "Business loan" },
  { key: "WORKING_CAPITAL", label: "Working capital" },
  { key: "LAP", label: "Loan against property" },
  { key: "HOME", label: "Home loan" },
  { key: "PERSONAL", label: "Personal loan" },
  { key: "VEHICLE", label: "Vehicle loan" },
  { key: "GOLD", label: "Gold loan" },
  { key: "EDUCATION", label: "Education loan" },
];
export const loanLabel = (t: LoanType) => LOAN_TYPES.find((x) => x.key === t)?.label ?? t;

export const DOC_LABELS: Record<string, string> = {
  pan: "PAN card",
  aadhaar: "Aadhaar",
  photo: "Photograph",
  bank_statement: "Bank statements (6–12 months)",
  itr: "ITR (2 years)",
  gst_returns: "GST returns",
  business_proof: "Business registration proof",
  salary_slips: "Salary slips (3 months)",
  property_papers: "Property papers",
  vehicle_quote: "Vehicle quotation",
  admission_letter: "Admission letter",
};

const BASE = ["pan", "aadhaar", "photo", "bank_statement"];
export const DOCS_FOR: Record<LoanType, string[]> = {
  BUSINESS: [...BASE, "itr", "gst_returns", "business_proof"],
  WORKING_CAPITAL: [...BASE, "itr", "gst_returns", "business_proof"],
  LAP: [...BASE, "itr", "property_papers"],
  HOME: [...BASE, "itr", "salary_slips", "property_papers"],
  PERSONAL: [...BASE, "salary_slips"],
  VEHICLE: [...BASE, "salary_slips", "vehicle_quote"],
  GOLD: ["pan", "aadhaar", "photo"],
  EDUCATION: [...BASE, "admission_letter"],
};

/** Stages a lead can move to from each stage. */
export const NEXT_STAGES: Record<LeadStage, LeadStage[]> = {
  NEW: ["CONTACTED", "DOCS_PENDING", "REJECTED"],
  CONTACTED: ["DOCS_PENDING", "LOGGED_IN", "REJECTED"],
  DOCS_PENDING: ["LOGGED_IN", "CONTACTED", "REJECTED"],
  LOGGED_IN: ["SANCTIONED", "DOCS_PENDING", "REJECTED"],
  SANCTIONED: ["DISBURSED", "REJECTED"],
  DISBURSED: [],
  REJECTED: ["NEW"],
};

export const OPEN_STAGES: LeadStage[] = ["NEW", "CONTACTED", "DOCS_PENDING", "LOGGED_IN", "SANCTIONED"];

/** Commission earned on a disbursed lead (lender pays % of disbursal; partner gets % of disbursal). */
export function payout(disbursed: unknown, lenderPct: unknown, partnerPct: unknown) {
  const amt = Number(disbursed ?? 0);
  const gross = (amt * Number(lenderPct ?? 0)) / 100;
  const partner = (amt * Number(partnerPct ?? 0)) / 100;
  return { gross, partner, net: gross - partner };
}
