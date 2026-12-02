"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, canAdmin, hashPassword, requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/action-form";

const ROLE = z.enum(["ADMIN", "MANAGER", "AGENT", "VIEWER"]);

const memberSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's name."),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  role: ROLE,
  password: z.string().min(8, "Temporary password must be at least 8 characters."),
});

export async function addMember(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!canAdmin(s.role)) return { error: "Only owners and admins can add people." };
  const p = memberSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  let user = await db.user.findUnique({ where: { email: d.email } });
  if (user) {
    const exists = await db.membership.findUnique({ where: { userId_organizationId: { userId: user.id, organizationId: s.org.id } } });
    if (exists) return { error: "This person is already in your team." };
    // Existing oneSEVEN user from another organisation: add membership, keep their password.
  } else {
    user = await db.user.create({ data: { name: d.name, email: d.email, passwordHash: await hashPassword(d.password) } });
  }
  await db.membership.create({ data: { userId: user.id, organizationId: s.org.id, role: d.role } });
  await audit(s, "member.add", "user", user.id, { role: d.role });
  revalidatePath("/settings/team");
  return { ok: Date.now() };
}

export async function changeRole(fd: FormData) {
  const s = await requireSession();
  if (!canAdmin(s.role)) return;
  const id = String(fd.get("membershipId"));
  const role = ROLE.parse(fd.get("role"));
  const m = await db.membership.findFirst({ where: { id, organizationId: s.org.id } });
  if (!m || m.role === "OWNER" || m.userId === s.user.id) return;
  await db.membership.update({ where: { id }, data: { role } });
  await audit(s, "member.role", "user", m.userId, { role });
  revalidatePath("/settings/team");
}

export async function removeMember(fd: FormData) {
  const s = await requireSession();
  if (!canAdmin(s.role)) return;
  const id = String(fd.get("membershipId"));
  const m = await db.membership.findFirst({ where: { id, organizationId: s.org.id } });
  if (!m || m.role === "OWNER" || m.userId === s.user.id) return;
  await db.$transaction([
    db.membership.delete({ where: { id } }),
    db.session.deleteMany({ where: { userId: m.userId, organizationId: s.org.id } }),
  ]);
  await audit(s, "member.remove", "user", m.userId);
  revalidatePath("/settings/team");
}
