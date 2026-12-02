import { canAdmin, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { date } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { addMember, changeRole, removeMember } from "../actions";

export const metadata = { title: "Team" };

const ROLES = [
  { key: "ADMIN", label: "Admin", help: "Everything, including team and apps" },
  { key: "MANAGER", label: "Manager", help: "All leads, lenders and partners" },
  { key: "AGENT", label: "Agent", help: "Add and work on leads" },
  { key: "VIEWER", label: "Viewer", help: "Read only" },
];

export default async function Team() {
  const s = await requireSession();
  const admin = canAdmin(s.role);
  const members = await db.membership.findMany({
    where: { organizationId: s.org.id },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { name: true, email: true } } },
  });
  return (
    <>
      <PageHeader title="Team" subtitle={`People who can sign in to ${s.org.name}.`} />
      <div className={`grid gap-6 ${admin ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr><th className="th">Name</th><th className="th">Role</th><th className="th">Joined</th><th className="th"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => {
                const locked = !admin || m.role === "OWNER" || m.userId === s.user.id;
                return (
                  <tr key={m.id}>
                    <td className="td"><span className="font-medium">{m.user.name}</span><span className="block text-xs text-slate-500">{m.user.email}</span></td>
                    <td className="td">
                      {locked ? (
                        <span>{m.role.charAt(0) + m.role.slice(1).toLowerCase()}</span>
                      ) : (
                        <form action={changeRole} className="flex gap-2">
                          <input type="hidden" name="membershipId" value={m.id} />
                          <label className="sr-only" htmlFor={`role-${m.id}`}>Role for {m.user.name}</label>
                          <select className="input py-1" id={`role-${m.id}`} name="role" defaultValue={m.role}>
                            {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                          </select>
                          <button className="btn-secondary min-h-0 py-1">Save</button>
                        </form>
                      )}
                    </td>
                    <td className="td">{date(m.createdAt)}</td>
                    <td className="td text-right">
                      {!locked && (
                        <form action={removeMember}>
                          <input type="hidden" name="membershipId" value={m.id} />
                          <button className="text-sm text-rose-700 hover:underline">Remove</button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {admin && (
          <section className="card p-5" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-3 font-semibold">Add a person</h2>
            <ActionForm action={addMember} className="space-y-3">
              <div><label className="label" htmlFor="name">Name</label><input className="input" id="name" name="name" required /></div>
              <div><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" required /></div>
              <div>
                <label className="label" htmlFor="role">Role</label>
                <select className="input" id="role" name="role" defaultValue="AGENT">
                  {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label} – {r.help}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="password">Temporary password</label>
                <input className="input" id="password" name="password" type="text" minLength={8} required autoComplete="off" />
                <p className="mt-1 text-xs text-slate-500">Share it with them privately. Email invites come later.</p>
              </div>
              <button className="btn-primary w-full">Add person</button>
            </ActionForm>
          </section>
        )}
      </div>
    </>
  );
}
