"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, canAdmin, requireSession } from "@/lib/auth";
import { appByKey } from "@/lib/apps";

export async function startTrial(fd: FormData) {
  const s = await requireSession();
  const app = appByKey(String(fd.get("app")));
  if (!app?.ready || !canAdmin(s.role)) redirect("/apps");
  await db.subscription.upsert({
    where: { organizationId_appKey: { organizationId: s.org.id, appKey: app.key } },
    create: { organizationId: s.org.id, appKey: app.key, status: "TRIAL" },
    update: { status: "TRIAL" },
  });
  await audit(s, "subscription.start", "subscription", app.key);
  redirect(app.href);
}
