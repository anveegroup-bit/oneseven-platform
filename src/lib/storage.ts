import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * File storage for uploaded documents. This local-disk driver writes under UPLOAD_DIR
 * (default ./uploads). For production, replace with an S3-compatible driver that keeps
 * the same three functions; keys already look like S3 object keys.
 */
const ROOT = path.resolve(process.env.UPLOAD_DIR ?? "uploads");

function resolveKey(key: string) {
  const p = path.resolve(ROOT, key);
  if (!p.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return p;
}

export async function putObject(key: string, data: Buffer) {
  const p = resolveKey(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, data, { flag: "wx" });
}

export async function getObject(key: string): Promise<Buffer> {
  return readFile(resolveKey(key));
}

export async function deleteObject(key: string) {
  await unlink(resolveKey(key)).catch(() => undefined);
}
