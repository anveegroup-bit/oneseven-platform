import { requireSession } from "@/lib/auth";
import { APPS } from "@/lib/apps";
import { AppCard } from "@/components/app-card";
import { OS, PageHeader } from "@/components/ui";

export const metadata = { title: "All apps" };

const CATS = [
  { id: "ERP", title: "ERP's", color: "#1D4ED8", desc: "Complete management software for your industry" },
  { id: "Finance", title: "Finance", color: "#0F7B5F", desc: "Money in, money out, and the capital to grow" },
  { id: "Sales", title: "Sales", color: "#C2410C", desc: "Find, call and close more customers" },
  { id: "Legal", title: "Legal", color: "#6D28D9", desc: "Legal cases, agreements, signatures and verification" },
  { id: "HR", title: "HR", color: "#0E7490", desc: "Pay your people on time, every time" },
] as const;

export default async function AllApps() {
  const s = await requireSession();
  return (
    <>
      <PageHeader eyebrow={<><OS /> apps</>} title="17 apps, one login" subtitle="Start with one app and add more as you grow. Every app works with the next." />
      {CATS.map((c) => (
        <section key={c.id} className="pt-6 pb-4" aria-labelledby={`cat-${c.id}`}>
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id={`cat-${c.id}`} className="flex items-center gap-3 text-[28px]">
              <i aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
              {c.title}
            </h2>
            <p className="text-[17px] text-muted">{c.desc}</p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
            {APPS.filter((a) => a.category === c.id).map((a) => (
              <AppCard key={a.key} app={a} subscribed={s.appKeys.includes(a.key)} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
