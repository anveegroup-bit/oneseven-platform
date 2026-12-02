import Link from "next/link";
import type { AppDef } from "@/lib/apps";
import { AppLockup } from "./ui";

export function AppCard({ app, subscribed }: { app: AppDef; subscribed: boolean }) {
  const cta = subscribed ? "Open app →" : app.ready ? "Start free trial →" : `Coming in wave ${app.wave}`;
  return (
    <Link
      href={subscribed ? app.href : `/apps/${app.key}`}
      className="card card-hover flex flex-col gap-3.5 p-[22px] focus-visible:ring-[3px] focus-visible:ring-focus/50 focus-visible:outline-none"
    >
      <AppLockup appKey={app.key} name={app.name} />
      <p className="flex-1 text-[15.5px] leading-relaxed text-muted">{app.description}</p>
      <p className={`text-[15.5px] ${subscribed || app.ready ? "text-link" : "text-muted-2"}`}>{cta}</p>
    </Link>
  );
}
