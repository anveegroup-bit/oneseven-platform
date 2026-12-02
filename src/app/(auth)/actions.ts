"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";

export type FormState = { error?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const user = await db.user.findUnique({
    where: { email: parsed.data.email },
    include: { memberships: { orderBy: { createdAt: "asc" }, take: 1 } },
  });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: "Email or password is incorrect." };
  }
  const m = user.memberships[0];
  if (!m) return { error: "This account is not part of any organisation yet." };
  await createSession(user.id, m.organizationId);
  redirect("/home");
}

const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  phone: z.string().trim().regex(/^[0-9+()\s-]{10,20}$/, "Enter a valid phone number.").optional().or(z.literal("")),
  organisation: z.string().trim().min(2, "Enter your organisation name."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (await db.user.findUnique({ where: { email: d.email } })) {
    return { error: "An account with this email already exists. Sign in instead." };
  }
  const passwordHash = await hashPassword(d.password);
  const { user, org } = await db.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: d.organisation } });
    const user = await tx.user.create({
      data: { name: d.name, email: d.email, phone: d.phone || null, passwordHash },
    });
    await tx.membership.create({ data: { userId: user.id, organizationId: org.id, role: "OWNER" } });
    // Every new organisation starts with a Capital trial.
    await tx.subscription.create({ data: { organizationId: org.id, appKey: "capital", status: "TRIAL" } });
    return { user, org };
  });
  await createSession(user.id, org.id);
  redirect("/home");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
