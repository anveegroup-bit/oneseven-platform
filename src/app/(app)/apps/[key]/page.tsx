import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { canAdmin, requireSession } from "@/lib/auth";
import { appByKey } from "@/lib/apps";
import { AppLockup, PageHeader } from "@/components/ui";
import { startTrial } from "../actions";

export default async function AppInfo({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const s = await requireSession();
  const app = appByKey(key);
  if (!app) notFound();
  if (s.appKeys.includes(app.key) && app.ready) redirect(app.href);
  return (
    <>
      <PageHeader title={app.name} subtitle={app.description} crumbs={[{ href: "/apps", label: "All apps" }]} />
      <div className="mb-6"><AppLockup appKey={app.key} name={app.name} size="lg" /></div>
      <div className="card max-w-2xl p-[22px] sm:p-[30px]">
        {app.ready ? (
          canAdmin(s.role) ? (
            <form action={startTrial}>
              <input type="hidden" name="app" value={app.key} />
              <p className="text-[17px] text-ink-2">Start a free trial of {app.name} for {s.org.name}.</p>
              <button className="btn-primary mt-4">Start free trial</button>
            </form>
          ) : (
            <p className="text-[17px] text-ink-2">Ask an owner or admin of {s.org.name} to add {app.name}.</p>
          )
        ) : (
          <>
            <p className="text-[17px] text-ink-2">
              {app.name} is planned for <strong>wave {app.wave}</strong> of the oneSEVEN roadmap. It will use the same login,
              team and billing you already have.
            </p>
            <Link href="/apps" className="btn-secondary mt-4">Back to all apps</Link>
          </>
        )}
      </div>
    </>
  );
}
