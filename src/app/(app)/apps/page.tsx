import { requireSession } from "@/lib/auth";
import { APPS } from "@/lib/apps";
import { AppCard } from "@/components/app-card";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "All apps" };

const CATS = ["ERP", "Finance", "Sales", "Legal", "HR"] as const;

export default async function AllApps() {
  const s = await requireSession();
  return (
    <>
      <PageHeader title="All apps" subtitle="17 apps, one login. Start with one and add more as you grow." />
      {CATS.map((c) => (
        <section key={c} className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{c}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {APPS.filter((a) => a.category === c).map((a) => (
              <AppCard key={a.key} app={a} subscribed={s.appKeys.includes(a.key)} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
