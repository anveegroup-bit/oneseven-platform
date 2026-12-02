/** The 17 oneSEVEN apps. `ready` apps have a working module in this codebase. */
export type AppDef = {
  key: string;
  name: string;
  category: "ERP" | "Finance" | "Sales" | "Legal" | "HR";
  description: string;
  href: string;
  ready: boolean;
  wave: number;
};

/** App icon from the website (public/icons). My Finance uses the "micro-finance" artwork. */
export const appIcon = (key: string) => `/icons/${key === "my-finance" ? "micro-finance" : key}.svg`;

export const APPS: AppDef[] = [
  { key: "capital", name: "Capital", category: "Finance", description: "Loan DSA workflows, leads, lenders and partner payouts.", href: "/capital", ready: true, wave: 2 },
  { key: "billing", name: "Billing", category: "Sales", description: "Quotations, GST invoices, payment reminders and sales reports.", href: "/billing", ready: true, wave: 1 },
  { key: "payments", name: "Payments", category: "Finance", description: "UPI payment links and QR codes, payment confirmations and collections.", href: "/payments", ready: true, wave: 1 },
  { key: "crm", name: "CRM", category: "Sales", description: "Leads, pipelines, follow-ups and sales dashboards.", href: "/apps/crm", ready: false, wave: 2 },
  { key: "my-school", name: "My School", category: "ERP", description: "Admissions, fees, attendance and parent communication.", href: "/apps/my-school", ready: false, wave: 2 },
  { key: "accounts", name: "Accounts", category: "Finance", description: "GST invoicing, ledgers, bank reconciliation and reports.", href: "/apps/accounts", ready: false, wave: 2 },
  { key: "my-finance", name: "My Finance", category: "ERP", description: "Loan origination, EMI schedules and collections for MFIs and NBFCs.", href: "/apps/my-finance", ready: false, wave: 3 },
  { key: "legalens", name: "LegaLens", category: "Legal", description: "High-volume legal case management for lenders.", href: "/apps/legalens", ready: false, wave: 3 },
  { key: "contracts", name: "Contracts", category: "Legal", description: "Draft, approve and store contracts with renewal reminders.", href: "/apps/contracts", ready: false, wave: 3 },
  { key: "esign", name: "eSign", category: "Legal", description: "Online signing with signer tracking and audit trail.", href: "/apps/esign", ready: false, wave: 3 },
  { key: "api", name: "API", category: "Legal", description: "Identity, bank, credit and business verification APIs.", href: "/apps/api", ready: false, wave: 3 },
  { key: "payroll", name: "Payroll", category: "HR", description: "Salary processing, statutory deductions and payslips.", href: "/apps/payroll", ready: false, wave: 4 },
  { key: "my-society", name: "My Society", category: "ERP", description: "Maintenance billing, visitors and member communication.", href: "/apps/my-society", ready: false, wave: 4 },
  { key: "my-hotel", name: "My Hotel", category: "ERP", description: "Reservations, front desk, housekeeping and billing.", href: "/apps/my-hotel", ready: false, wave: 4 },
  { key: "my-hospital", name: "My Hospital", category: "ERP", description: "OPD, IPD, billing, pharmacy and patient records.", href: "/apps/my-hospital", ready: false, wave: 4 },
  { key: "health", name: "Health", category: "Finance", description: "Healthcare finance for patients, hospitals and clinics.", href: "/apps/health", ready: false, wave: 4 },
  { key: "voice", name: "Voice", category: "Sales", description: "AI voice agents that answer, call out and hand over.", href: "/apps/voice", ready: false, wave: 4 },
];

export const appByKey = (key: string) => APPS.find((a) => a.key === key);
