import Link from "next/link";
import type { AppDef } from "@/lib/apps";

const CAT_COLOR: Record<AppDef["category"], string> = {
  ERP: "#1D4ED8", Finance: "#0F7B5F", Sales: "#C2410C", Legal: "#6D28D9", HR: "#0E7490",
};

export function AppCard({ app, subscribed }: { app: AppDef; subscribed: boolean }) {
  const status = subscribed ? "Open" : app.ready ? "Start trial" : `Coming in wave ${app.wave}`;
  return (
    <Link href={subscribed ? app.href : `/apps/${app.key}`} className="card group flex flex-col p-5 hover:border-brand-500 hover:shadow-sm">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-sm font-semibold text-white"
          style={{ background: CAT_COLOR[app.category] }}
        >
          {app.name.replace("My ", "").slice(0, 2)}
        </span>
        <div>
          <p className="font-medium text-slate-900">{app.name}</p>
          <p className="text-xs text-slate-500">{app.category}</p>
        </div>
      </div>
      <p className="mt-3 flex-1 text-sm text-slate-600">{app.description}</p>
      <p className={`mt-4 text-sm font-medium ${subscribed || app.ready ? "text-brand-600" : "text-slate-500"}`}>
        {status}{subscribed || app.ready ? " →" : ""}
      </p>
    </Link>
  );
}
