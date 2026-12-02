import Link from "next/link";
import type { LeadStage } from "@prisma/client";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`os-wordmark ${className}`}>
      <span className="o">one</span>SEVEN
    </span>
  );
}

export function PageHeader({
  title, subtitle, actions, crumbs,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  crumbs?: { href: string; label: string }[];
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1 text-sm text-slate-500">
            {crumbs.map((c) => (
              <span key={c.href}>
                <Link className="hover:text-slate-800 hover:underline" href={c.href}>{c.label}</Link>
                <span aria-hidden="true"> / </span>
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export const STAGES: { key: LeadStage; label: string; cls: string }[] = [
  { key: "NEW", label: "New", cls: "bg-slate-100 text-slate-700" },
  { key: "CONTACTED", label: "Contacted", cls: "bg-sky-100 text-sky-800" },
  { key: "DOCS_PENDING", label: "Docs pending", cls: "bg-amber-100 text-amber-800" },
  { key: "LOGGED_IN", label: "Logged in", cls: "bg-indigo-100 text-indigo-800" },
  { key: "SANCTIONED", label: "Sanctioned", cls: "bg-teal-100 text-teal-800" },
  { key: "DISBURSED", label: "Disbursed", cls: "bg-emerald-100 text-emerald-800" },
  { key: "REJECTED", label: "Rejected", cls: "bg-rose-100 text-rose-800" },
];

export const stageInfo = (s: LeadStage) => STAGES.find((x) => x.key === s)!;

export function StageBadge({ stage }: { stage: LeadStage }) {
  const s = stageInfo(stage);
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-medium text-slate-800">{title}</p>
      {children && <div className="text-sm text-slate-600">{children}</div>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{message}</p>;
}
