import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import data from "./demo-data.json";

export type Person = (typeof data.people)[number] & { tampered?: boolean };
export type SampleDoc = (typeof data.documents)[number] & { tampered?: boolean; owner?: string; taxId?: string; registrationNumber?: string; validUntil?: string };
export type Company = (typeof data.mocRegistry)[number];

export const demoData = data;

let cache: Map<string, { type: "person"; item: Person } | { type: "document"; item: SampleDoc }> | null = null;

/** Maps sha256 of each bundled sample image to the record it represents (our stand-in for OCR). */
export function sampleIndex() {
  if (cache) return cache;
  cache = new Map();
  const dir = path.join(process.cwd(), "public", "samples");
  for (const p of [...data.people, ...data.seedPeople] as Person[]) {
    const f = path.join(dir, p.file);
    if (fs.existsSync(f)) cache.set(sha256(fs.readFileSync(f)), { type: "person", item: p });
  }
  for (const d of data.documents as SampleDoc[]) {
    const f = path.join(dir, d.file);
    if (fs.existsSync(f)) cache.set(sha256(fs.readFileSync(f)), { type: "document", item: d });
  }
  return cache;
}

export function sha256(buf: Buffer | Uint8Array) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}
