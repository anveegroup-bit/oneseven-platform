import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { APPS } from "@/lib/apps";
import { AppCard } from "@/components/app-card";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Home" };

export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const s = await requireSession();
  const { denied } = await searchParams;
  const mine = APPS.filter((a) => s.appKeys.includes(a.key));
  return (
    <>
      <PageHeader title={`Hello, ${s.user.name.split(" ")[0]}`} subtitle={`You're signed in to ${s.org.name}.`} />
      {denied && (
        <p role="alert" className="mb-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your role doesn&apos;t have access to that page. Ask an owner or admin if you need it.
        </p>
      )}
      <h2 className="mb-3 text-lg font-semibold">Your apps</h2>
      {mine.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((a) => <AppCard key={a.key} app={a} subscribed />)}
        </div>
      ) : (
        <p className="text-sm text-slate-600">No apps yet. <Link className="text-brand-600 hover:underline" href="/apps">Browse all apps</Link>.</p>
      )}
      <p className="mt-8 text-sm text-slate-600">
        16 more oneSEVEN apps are on the way. <Link className="font-medium text-brand-600 hover:underline" href="/apps">See all apps</Link>
      </p>
    </>
  );
}
