import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getObject } from "@/lib/storage";

/** Streams an uploaded document to signed-in members of the owning organisation only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || !s.appKeys.includes("capital")) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const f = await db.documentFile.findFirst({ where: { id, organizationId: s.org.id } });
  if (!f) return new Response("Not found", { status: 404 });
  const data = await getObject(f.storageKey).catch(() => null);
  if (!data) return new Response("File is missing from storage", { status: 410 });
  const download = new URL(req.url).searchParams.has("download");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": f.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${f.filename.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
