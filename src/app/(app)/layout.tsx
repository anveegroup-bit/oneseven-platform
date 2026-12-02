import { requireSession, canAdmin } from "@/lib/auth";
import { Sidebar } from "@/components/sidebar";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const groups = [
    { items: [{ href: "/home", label: "Home" }, { href: "/apps", label: "All apps" }] },
    ...(s.appKeys.includes("capital")
      ? [{
          title: "Capital",
          icon: "/icons/capital.svg",
          items: [
            { href: "/capital", label: "Dashboard" },
            { href: "/capital/leads", label: "Leads" },
            { href: "/capital/pipeline", label: "Pipeline" },
            { href: "/capital/lenders", label: "Lenders" },
            { href: "/capital/partners", label: "Partners" },
            { href: "/capital/payouts", label: "Payouts" },
          ],
        }]
      : []),
    ...(s.appKeys.includes("billing")
      ? [{
          title: "Billing",
          icon: "/icons/billing.svg",
          items: [
            { href: "/billing", label: "Dashboard" },
            { href: "/billing/invoices", label: "Invoices" },
            { href: "/billing/quotes", label: "Quotations" },
            { href: "/billing/customers", label: "Customers" },
            { href: "/billing/items", label: "Items" },
            { href: "/billing/settings", label: "Business details" },
          ],
        }]
      : []),
    ...(s.appKeys.includes("payments")
      ? [{
          title: "Payments",
          icon: "/icons/payments.svg",
          items: [
            { href: "/payments", label: "Collections" },
            { href: "/payments/requests", label: "Payment requests" },
          ],
        }]
      : []),
    {
      title: "Settings",
      items: [
        { href: "/settings/profile", label: "Your profile" },
        { href: "/settings/team", label: "Team" },
        ...(canAdmin(s.role) ? [{ href: "/settings/activity", label: "Activity log" }] : []),
      ],
    },
  ];
  return (
    <div className="min-h-full lg:flex">
      <Sidebar groups={groups} orgName={s.org.name} userName={s.user.name} role={s.role} logoutAction={logout} />
      <main className="min-w-0 flex-1 px-4 py-7 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-[1200px]">{children}</div>
      </main>
    </div>
  );
}
