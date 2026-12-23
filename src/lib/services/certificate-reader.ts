/**
 * Reads the English text on real business certificates (patent tax and MOC), with the same
 * on-server text reader as ID cards. It only fills in the form: the merchant checks every field.
 * Numbers must read the same twice, otherwise they're left empty for the merchant to type.
 */
import sharp from "sharp";
import { PSM } from "tesseract.js";
import type { DocKind } from "../types";
import { timeout, worker } from "./mrz";

export type CertificateFields = { businessName?: string; registrationNumber?: string; taxId?: string; owner?: string; validUntil?: string };
type Word = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } };

// Results by file, so a later "Save details" can tell if the merchant changed what we read.
const cache = new Map<string, CertificateFields>();
export function certificateFor(fileId: string) { return cache.get(fileId) ?? null; }

export async function readCertificate(kind: DocKind, fileId: string, image: Buffer): Promise<CertificateFields | null> {
  try {
    const read = kind === "patent_certificate" ? readPatent(image) : readMoc(image);
    const fields = await Promise.race([read, timeout<null>(25000, "reading took too long")]);
    if (!fields || !Object.values(fields).some(Boolean)) return null;
    cache.set(fileId, fields);
    return fields;
  } catch (e) {
    console.error("[Certificate reader] read failed:", e instanceof Error ? e.message : e);
    return null; // no auto-fill, the merchant types the details
  }
}

const preparePage = (image: Buffer, width: number) => sharp(image).rotate().grayscale().resize({ width }).png().toBuffer();

async function recognise(page: Buffer) {
  const w = await worker();
  await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, tessedit_char_whitelist: "" });
  const { data } = await w.recognize(page, {}, { text: true, blocks: true });
  const words: Word[] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  return { text: data.text, words };
}

/** Tidy a name: one space between words, and "CO, LTD." or "CO.,LTD" written the usual way. */
function tidyName(s?: string) {
  const v = s?.replace(/\s+/g, " ").trim().toUpperCase().replace(/\bCO[.,\s]+LTD\b\.?/, "CO., LTD.");
  return v && /[A-Z]{2}/.test(v) ? v : undefined;
}

/* ---------------- Patent tax certificate ---------------- */
async function readPatent(image: Buffer) {
  return parsePatent((await recognise(await preparePage(image, 1600))).text);
}

export function parsePatent(text: string): CertificateFields | null {
  if (!/patent\s+tax/i.test(text)) return null; // some other paper
  // The label changes between years: "Company's name", "Enterprise's name", "Owner/Representative's name"
  const after = (who: string) => {
    const label = new RegExp(`^.*\\b(?:${who})\\S{0,4}\\s+name[\\s:;.~-]+`, "i");
    const line = text.split("\n").find((l) => label.test(l));
    return tidyName(line?.replace(label, "").replace(/\s+nationality\b.*$/i, ""));
  };
  // Printed twice, in the Khmer block and the English block
  const taxIds = [...text.matchAll(/\b([A-Z]\d{3})\s?[-–]\s?(\d{9})\b/g)].map((m) => `${m[1]}-${m[2]}`);
  const year = text.match(/patent\s+tax\s+(20\d\d)\b/i)?.[1];
  return {
    businessName: after("company|enterprise|business"),
    owner: after("owner|representative"),
    taxId: taxIds.length > 1 && new Set(taxIds).size === 1 ? taxIds[0] : undefined,
    // No end date is printed. Next year's patent is due by 31 March, so this one counts until then.
    validUntil: year ? `${Number(year) + 1}-03-31` : undefined,
  };
}

/* ---------------- MOC certificate ---------------- */
async function readMoc(image: Buffer): Promise<CertificateFields | null> {
  const page = await preparePage(image, 2000);
  const { text, words } = await recognise(page);
  if (!/certificate\s+of\s+(incorporation|registration)/i.test(text)) return null; // some other paper

  // Labels are on the left and values on the right, so match them by position, not by line of text
  const mid = (w: Word) => (w.bbox.y0 + w.bbox.y1) / 2;
  const is = (w: Word | undefined, s: string) => w?.text.toUpperCase().replace(/[^A-Z]/g, "") === s;
  const name = words.find((w) => is(w, "NAME"));
  const number = words.find((w, i) => is(w, "NUMBER") && is(words[i - 1], "REGISTRATION"));

  let businessName: string | undefined;
  if (name) {
    const h = name.bbox.y1 - name.bbox.y0;
    const value = words.filter((w) => w.bbox.x0 > name.bbox.x1 && Math.abs(mid(w) - mid(name)) < h && /[A-Z0-9&]/i.test(w.text));
    businessName = tidyName(value.sort((a, b) => a.bbox.x0 - b.bbox.x0).map((w) => w.text).join(" ").replace(/^\S\s+/, "")); // a tilted ":" can read as a stray letter
  }

  let registrationNumber: string | undefined;
  if (number) {
    const h = number.bbox.y1 - number.bbox.y0;
    // The value sits between the Khmer and English labels, so allow it to be a little higher
    const value = words
      .filter((w) => w.bbox.x0 > number.bbox.x1 && /^\d{5,10}$/.test(w.text) && Math.abs(mid(w) - mid(number)) < h * 4)
      .sort((a, b) => Math.abs(mid(a) - mid(number)) - Math.abs(mid(b) - mid(number)))[0];
    // Read it again close up: only trust it when both readings are the same
    if (value && (await readDigits(page, value)) === value.text) registrationNumber = value.text;
  }
  return { businessName, registrationNumber };
}

async function readDigits(page: Buffer, { bbox }: Word) {
  const pad = Math.round((bbox.y1 - bbox.y0) * 0.6);
  const left = Math.max(0, bbox.x0 - pad), top = Math.max(0, bbox.y0 - pad);
  const crop = await sharp(page).extract({ left, top, width: bbox.x1 - bbox.x0 + pad * 2, height: bbox.y1 - bbox.y0 + pad * 2 }).resize({ height: 100 }).png().toBuffer();
  const w = await worker();
  await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: "0123456789" });
  return (await w.recognize(crop)).data.text.replace(/\D/g, "");
}
