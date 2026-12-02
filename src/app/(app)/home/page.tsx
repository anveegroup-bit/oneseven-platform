import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { APPS } from "@/lib/apps";
import { AppCard } from "@/components/app-card";
import { OS, PageHeader } from "@/components/ui";

export const metadata = { title: "Home" };

export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string; reset?: string; welcome?: string }> }) {
  const s = await requireSession();
  const { denied, reset, welcome } = await searchParams;
  const mine = APPS.filter((a) => s.appKeys.includes(a.key));
  const next = APPS.filter((a) => !s.appKeys.includes(a.key)).slice(0, 3);
  return (
    <>
      <PageHeader eyebrow={s.org.name} title={`Hello, ${s.user.name.split(" ")[0]}`} subtitle="Pick up where you left off." />
      {(reset || welcome) && (
        <p role="status" className="mb-6 rounded-[10px] border border-ok/30 bg-ok/10 px-4 py-3 text-[15px] text-ok">
          {reset ? "Your password has been changed." : `Welcome to ${s.org.name}!`}
        </p>
      )}
      {denied && (
        <p role="alert" className="mb-6 rounded-[10px] border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-[15px] text-amber-200">
          Your role doesn&apos;t have access to that page. Ask an owner or admin if you need it.
        </p>
      )}
      <h2 className="mb-5 text-[28px]">Your apps</h2>
      {mine.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
          {mine.map((a) => <AppCard key={a.key} app={a} subscribed />)}
        </div>
      ) : (
        <p className="text-muted">No apps yet. <Link className="link" href="/apps">Browse all apps</Link>.</p>
      )}

      <section className="mt-12 rounded-2xl bg-soft p-8" aria-labelledby="more-h">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="more-h" className="text-[23px]">More from <OS /></h2>
          <Link href="/apps" className="link">See all 17 apps →</Link>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
          {next.map((a) => <AppCard key={a.key} app={a} subscribed={false} />)}
        </div>
      </section>
    </>
  );
}
