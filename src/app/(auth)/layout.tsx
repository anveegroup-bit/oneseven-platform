import { Wordmark } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
        <Wordmark className="text-2xl" />
        <div>
          <p className="text-sm uppercase tracking-widest text-brand-500">17 apps · one login</p>
          <h2 className="mt-3 max-w-md text-4xl font-light leading-tight">
            AI-first software that works while you do.
          </h2>
          <p className="mt-4 max-w-md text-slate-300">
            ERP, finance, sales, legal and HR on one connected platform.
          </p>
        </div>
        <p className="text-sm text-slate-400">© {new Date().getFullYear()} oneSEVEN Technologies, Pune</p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Wordmark className="mb-8 block text-2xl text-navy-900 lg:hidden" />
          {children}
        </div>
      </main>
    </div>
  );
}
