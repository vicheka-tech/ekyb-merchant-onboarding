/**
 * Reads the machine-readable lines (MRZ) printed at the bottom of a Khmer ID card
 * and on a passport photo page. Runs on this server with Tesseract (no outside service).
 * Every number is checked with the check digits printed in the MRZ. A field whose
 * check digit doesn't match is left empty for the merchant to type, never guessed.
 */
import path from "node:path";
import sharp from "sharp";
import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import { DATA_DIR } from "../db";

export type MrzFields = {
  idType: "national_id" | "passport";
  fullName?: string;
  idNumber?: string;
  dob?: string; // YYYY-MM-DD
  expiry?: string; // YYYY-MM-DD
  sex?: string;
  readerError?: string; // set when the reader itself couldn't start (setup problem)
};

// Point Tesseract at its files directly, so it works even if the bundler moves things around.
const NM = path.join(process.cwd(), "node_modules");
const LANG_PATH = path.join(NM, "@tesseract.js-data/eng/4.0.0_best_int");
const WORKER_PATH = path.join(NM, "tesseract.js/src/worker-script/node/index.js");
let workerP: Promise<Worker> | null = null;
export function worker() {
  workerP ??= createWorker("eng", OEM.LSTM_ONLY, {
    langPath: LANG_PATH, workerPath: WORKER_PATH, cachePath: path.join(DATA_DIR, ".ocr-cache"), gzip: true,
    logger: () => {}, errorHandler: (e) => console.error("[ID reader]", e),
  });
  workerP.catch(() => { workerP = null; }); // try again next time
  return workerP;
}

// Results by file, so a later "Save details" can tell if the merchant changed what we read.
const cache = new Map<string, MrzFields | null>();
export function mrzFor(fileId: string) { return cache.get(fileId) ?? null; }

export const timeout = <T,>(ms: number, msg: string) => new Promise<T>((_, rej) => setTimeout(() => rej(new Error(msg)), ms));

export async function readMrz(fileId: string, image: Buffer): Promise<MrzFields | null> {
  // 1. Start the reader. If this fails, say so loudly: it's a setup problem, not a bad photo.
  try {
    await Promise.race([worker(), timeout(20000, "the reader took more than 20 s to start")]);
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    console.error(`\n[ID reader] COULD NOT START, auto-fill is off: ${why}\n` +
      "  Fix: run `npm install tesseract.js@7 @tesseract.js-data/eng sharp`, check next.config.ts has\n" +
      '  serverExternalPackages: ["better-sqlite3", "tesseract.js", "sharp"], then stop and restart the app.\n');
    return { idType: "national_id", readerError: why };
  }
  // 2. Read the card. Not finding the lines is normal (blurry, cut off, not an ID): just no auto-fill.
  try {
    const res = await Promise.race([readInner(image), timeout<null>(25000, "reading took too long")]);
    cache.set(fileId, res);
    console.log(`[ID reader] ${res ? `read ${Object.entries(res).filter(([k, v]) => v && k !== "idType").length} fields` : "no machine-readable lines found"}`);
    return res;
  } catch (e) {
    console.error("[ID reader] read failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

async function readInner(image: Buffer): Promise<MrzFields | null> {
  // Cards are often held at a slight angle: try straight first, then a few small turns.
  let best: { f: MrzFields; score: number } | null = null;
  for (const angle of [0, -4, 4, -8, 8]) {
    const r = await readAt(image, angle);
    if (r && (!best || r.score > best.score)) best = r;
    if (best && best.score === 3) break;
  }
  // Need at least two of number / birth date / expiry to pass their check digits,
  // so we know these really are the MRZ lines and not random text.
  return best && best.score >= 2 ? best.f : null;
}

async function readAt(image: Buffer, angle: number): Promise<{ f: MrzFields; score: number } | null> {
  const base = sharp(image).rotate().grayscale();
  const turned = angle ? await base.rotate(angle, { background: "#808080" }).png().toBuffer() : await base.png().toBuffer();
  const meta = await sharp(turned).resize({ width: 1600 }).png().toBuffer({ resolveWithObject: true });
  const W = meta.info.width, H = meta.info.height;
  const w = await worker();

  // Pass 1: find where the MRZ lines are (long runs of capitals, digits and "<").
  await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, tessedit_char_whitelist: "" });
  const p1 = await w.recognize(meta.data, {}, { blocks: true });
  const words = (p1.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  const mrzWords = words.filter((x) => {
    const t = x.text.replace(/[«‹]/g, "<");
    return t.length >= 8 && (t.match(/[A-Z0-9<]/g) ?? []).length / t.length > 0.8 && /<|KHM/.test(t);
  });
  const candidates: string[][] = [];
  if (mrzWords.length) {
    const x0 = Math.max(0, Math.min(...mrzWords.map((x) => x.bbox.x0)));
    const x1 = Math.min(W, Math.max(...mrzWords.map((x) => x.bbox.x1)));
    const y0 = Math.min(...mrzWords.map((x) => x.bbox.y0));
    const y1 = Math.max(...mrzWords.map((x) => x.bbox.y1));
    const lineH = Math.max(...mrzWords.map((x) => x.bbox.y1 - x.bbox.y0));
    const left = Math.max(0, Math.round(x0 - lineH * 1.5));
    const top = Math.max(0, Math.round(y0 - lineH * 1.2));
    const width = Math.min(W - left, Math.round(x1 - x0 + lineH * 3));
    const height = Math.min(H - top, Math.round(y1 - y0 + lineH * 2.4));
    // Pass 2: crop to the MRZ, make the letters about 48px tall and sharp black on white.
    const scale = Math.min(4, Math.max(1, 48 / Math.max(10, lineH)));
    const crop = await sharp(meta.data).extract({ left, top, width, height })
      .resize({ width: Math.round(width * scale) }).normalise().sharpen().png().toBuffer();
    await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<" });
    for (const img of [crop, await sharp(crop).threshold(140).png().toBuffer()]) {
      const r = await w.recognize(img);
      candidates.push(r.data.text.split("\n").map((s) => s.replace(/\s/g, "")).filter((s) => s.length >= 20));
    }
  }
  // Also try the lines from pass 1, in case the crop missed.
  candidates.push(p1.data.text.split("\n").map((s) => s.replace(/[«‹]/g, "<").replace(/[^A-Z0-9<]/g, "")).filter((s) => s.length >= 20));

  // Keep the reading that passes the most check digits.
  let best: { f: MrzFields; score: number } | null = null;
  for (const lines of candidates) {
    const r = parse(lines);
    if (r && (!best || r.score > best.score)) best = r;
  }
  return best;
}

/* ---------------- MRZ parsing (ICAO 9303) ---------------- */
const DIGIT_FIX: Record<string, string> = { O: "0", Q: "0", D: "0", U: "0", I: "1", L: "1", T: "1", Z: "2", S: "5", B: "8", G: "6", A: "4" };
const ALPHA_FIX: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G", "4": "A" };
const digits = (s: string) => s.split("").map((c) => DIGIT_FIX[c] ?? c).join("");
const alpha = (s: string) => s.split("").map((c) => ALPHA_FIX[c] ?? c).join("");

function check(s: string) {
  const w = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const v = c === "<" ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55;
    sum += v * w[i % 3];
  }
  return String(sum % 10);
}
// Value + its check digit. Tries the read as-is, then with digit look-alikes fixed.
function verified(value: string, cd: string, numeric: boolean) {
  const c = digits(cd);
  for (const v of numeric ? [digits(value)] : [value, digits(value)]) if (/^\d$/.test(c) && check(v) === c) return v;
  return undefined;
}
function date(yymmdd: string | undefined, future: boolean) {
  if (!yymmdd || !/^\d{6}$/.test(yymmdd)) return undefined;
  const yy = +yymmdd.slice(0, 2), mm = +yymmdd.slice(2, 4), dd = +yymmdd.slice(4, 6);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return undefined;
  const now = new Date().getFullYear() % 100;
  const century = future ? (yy < 70 ? 2000 : 1900) : yy > now ? 1900 : 2000;
  return `${century + yy}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
}
// "<" is often read as K, L, C or E. Fillers come in runs, so a run of 3+ of these is filler.
function cleanFiller(s: string) {
  return s.replace(/<[<KLCE]*$/g, (m) => "<".repeat(m.length)).replace(/(?<=<)[KLCE](?=<)/g, "<");
}
// A chunk that is really filler read wrongly, e.g. "SLLLLLLLRLS"
const fillerLike = (x: string) => x.length === 1 || (x.length >= 4 && (x.match(/[<KLCE]/g) ?? []).length / x.length >= 0.75);
function name(raw: string) {
  const s = alpha(cleanFiller(raw)).replace(/<+$/, "");
  const [sur, ...rest] = s.split(/<<+/);
  const given: string[] = [];
  for (const part of (rest[0] ?? "").split("<")) { if (!part || fillerLike(part)) break; given.push(part); }
  const tidy = (x: string) => x.replace(/[^A-Z]/g, "");
  const full = [tidy(sur ?? ""), ...given.map(tidy)].filter(Boolean).join(" ");
  return full.length >= 3 ? full : undefined;
}

function parse(lines: string[]): { f: MrzFields; score: number } | null {
  const ls = lines.map((l) => l.toUpperCase().replace(/[^A-Z0-9<]/g, ""));
  // Passport (TD3): 2 lines of 44, the first starts with P
  const pi = ls.findIndex((l) => /^P[A-Z<]/.test(l) && l.length >= 30);
  if (pi >= 0 && ls[pi + 1]) {
    const l1 = ls[pi].padEnd(44, "<"), l2 = ls[pi + 1].padEnd(44, "<");
    const num = verified(l2.slice(0, 9), l2[9], false);
    const dob = verified(l2.slice(13, 19), l2[19], true);
    const exp = verified(l2.slice(21, 27), l2[27], true);
    const sex = l2[20] === "M" || l2[20] === "F" ? l2[20] : undefined;
    const f: MrzFields = { idType: "passport", fullName: name(l1.slice(5)), idNumber: num?.replace(/<+$/, ""), dob: date(dob, false), expiry: date(exp, true), sex };
    return { f, score: [num, dob, exp].filter(Boolean).length };
  }
  // ID card (TD1): 3 lines of 30, the first starts with I, A or C
  const ii = ls.findIndex((l) => /^[IAC][A-Z<0-9]/.test(l) && l.length >= 20);
  if (ii >= 0 && ls[ii + 1]) {
    const l1 = ls[ii].padEnd(30, "<"), l2 = ls[ii + 1].padEnd(30, "<"), l3 = (ls[ii + 2] ?? "").padEnd(30, "<");
    let num = verified(l1.slice(5, 14), l1[14], false);
    // Some cards put the number in the optional field when it is longer than 9
    if (!num) {
      const m = digits(l1.slice(5, 16)).match(/^(\d{9,10})(\d)/);
      if (m && check(m[1]) === m[2]) num = m[1];
    }
    // Line 2 may have stray characters in front: find the YYMMDD+check that validates
    let dob: string | undefined, exp: string | undefined, sex: string | undefined;
    for (let s = 0; s <= Math.min(4, l2.length - 15) && !(dob && exp); s++) {
      const seg = l2.slice(s);
      const d = verified(seg.slice(0, 6), seg[6], true);
      const e = verified(seg.slice(8, 14), seg[14], true);
      if (d || e) { dob = d; exp = e; sex = /[MF]/.test(seg[7]) ? seg[7] : undefined; }
    }
    const f: MrzFields = { idType: "national_id", fullName: name(l3), idNumber: num?.replace(/<+$/, ""), dob: date(dob, false), expiry: date(exp, true), sex };
    return { f, score: [num, dob, exp].filter(Boolean).length };
  }
  return null;
}
