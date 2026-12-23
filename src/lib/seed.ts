/** Fills the console with two weeks of believable history so the queue and dashboard aren't empty. */
import fs from "node:fs";
import path from "node:path";
import { db, UPLOAD_DIR } from "./db";
import { demoData } from "./demo";
import { createApp, storeFile, saveApp, audit } from "./apps";
import { readIdDocument } from "./services/ocr";
import { runChecks } from "./risk";
import { buildKhqr } from "./khqr";
import { PROVINCES } from "./services/geo";
import type { BusinessType } from "./types";

const SAMPLES = path.join(process.cwd(), "public", "samples");
const read = (f: string) => fs.readFileSync(path.join(SAMPLES, f));

type Plan = {
  person: number; type: BusinessType; shop: string; category: string; volume: number; province: string; daysAgo: number;
  outcome: "auto" | "review" | "approved" | "rejected" | "info" | "draft";
  tweak?: "far" | "passive" | "manual_id" | "no_location" | "liveness_fail";
  note?: string;
};

const PLANS: Plan[] = [
  { person: 0, type: "individual", shop: "Pisey Iced Coffee Cart", category: "Food & drinks", volume: 1200, province: "Phnom Penh", daysAgo: 13, outcome: "auto" },
  { person: 1, type: "individual", shop: "Chantha Fresh Vegetables", category: "Grocery & mini-mart", volume: 2500, province: "Kandal", daysAgo: 12, outcome: "auto" },
  { person: 2, type: "individual", shop: "Nich Fashion (Facebook shop)", category: "Clothing & accessories", volume: 3000, province: "Phnom Penh", daysAgo: 11, outcome: "auto" },
  { person: 3, type: "individual", shop: "Ratha Motor Repair", category: "Services", volume: 4000, province: "Battambang", daysAgo: 10, outcome: "review", tweak: "far", note: "Owner confirmed by phone the photo was taken at his second workshop." },
  { person: 4, type: "individual", shop: "Sokheng Souvenirs", category: "Other", volume: 2200, province: "Siem Reap", daysAgo: 9, outcome: "auto" },
  { person: 5, type: "individual", shop: "Sophal Phone Accessories", category: "Phone & electronics", volume: 18000, province: "Kampong Cham", daysAgo: 8, outcome: "approved", note: "Volume is plausible: shop photo shows a busy wholesale counter." },
  { person: 6, type: "individual", shop: "Sreyleak Beauty Corner", category: "Beauty & salon", volume: 1500, province: "Phnom Penh", daysAgo: 7, outcome: "auto" },
  { person: 7, type: "individual", shop: "Vibol Rice Shop", category: "Grocery & mini-mart", volume: 3500, province: "Takeo", daysAgo: 6, outcome: "rejected", tweak: "liveness_fail", note: "Selfie frames show a phone screen held up to the camera." },
  { person: 8, type: "individual", shop: "Davy Pepper & Spices", category: "Food & drinks", volume: 900, province: "Kampot", daysAgo: 5, outcome: "auto" },
  { person: 9, type: "individual", shop: "Channary Beach Snacks", category: "Food & drinks", volume: 1800, province: "Preah Sihanouk", daysAgo: 4, outcome: "info", tweak: "no_location", note: "Please retake the shop photo with location turned on." },
  { person: 10, type: "individual", shop: "Sokunthea Bakery", category: "Food & drinks", volume: 2600, province: "Phnom Penh", daysAgo: 3, outcome: "auto" },
  { person: 11, type: "individual", shop: "Pheakdey Hardware", category: "Hardware & building", volume: 14000, province: "Svay Rieng", daysAgo: 2, outcome: "review" },
  { person: 0, type: "individual", shop: "Pisey Coffee (2nd cart)", category: "Food & drinks", volume: 800, province: "Phnom Penh", daysAgo: 2, outcome: "review", tweak: "passive" },
  { person: 2, type: "individual", shop: "Nich Kids Clothes", category: "Clothing & accessories", volume: 1100, province: "Phnom Penh", daysAgo: 1, outcome: "review", tweak: "manual_id" },
  { person: 4, type: "individual", shop: "Sokheng Tuk-tuk Tours", category: "Transport", volume: 1600, province: "Siem Reap", daysAgo: 1, outcome: "auto" },
  { person: 6, type: "individual", shop: "Sreyleak Nails", category: "Beauty & salon", volume: 1300, province: "Phnom Penh", daysAgo: 0, outcome: "auto" },
  { person: 8, type: "individual", shop: "Davy Crab Market", category: "Food & drinks", volume: 2100, province: "Kep", daysAgo: 0, outcome: "draft" },
  { person: 10, type: "individual", shop: "", category: "", volume: 0, province: "", daysAgo: 0, outcome: "draft" },
];

export function seedIfEmpty() {
  const done = db().prepare("SELECT value FROM meta WHERE key = 'seeded'").get();
  if (!done) seed();
}

export function resetAll() {
  const d = db();
  d.exec("DELETE FROM co_owners; DELETE FROM applications; DELETE FROM files; DELETE FROM audit_log; DELETE FROM sms_outbox; DELETE FROM otps; DELETE FROM meta WHERE key IN ('seeded','ref_seq');");
  for (const f of fs.readdirSync(UPLOAD_DIR)) fs.rmSync(path.join(UPLOAD_DIR, f), { force: true });
  seed();
}

function seed() {
  const d = db();
  d.prepare("INSERT INTO meta (key, value) VALUES ('seeded', '1') ON CONFLICT(key) DO UPDATE SET value='1'").run();
  let phoneN = 10_234_500;
  const phones = new Map<number, string>(); // same person, same phone (so they aren't flagged as duplicates)
  for (const p of PLANS) {
    const person = demoData.seedPeople[p.person];
    const submitted = new Date(Date.now() - p.daysAgo * 864e5 - Math.random() * 6 * 3600e3);
    const minutes = 3 + Math.random() * 6;
    const created = new Date(submitted.getTime() - minutes * 60e3);
    const phone = phones.get(p.person) ?? "+855" + String(phoneN++ * 7).slice(0, 8);
    phones.set(p.person, phone);
    const app = createApp(phone, created.toISOString());
    const at = (m: number) => new Date(created.getTime() + m * 60e3).toISOString();
    if (p.outcome === "draft" && !p.shop) { app.step = "business_type"; saveApp(app); continue; }

    app.data.businessType = p.type;
    app.data.business = { shopName: p.shop, category: p.category, monthlyVolumeUsd: p.volume, province: p.province, address: `${person.address}` };
    const idFile = storeFile(app.id, "id", "image/png", read(person.file));
    const idx = readIdDocument(idFile.sha, idFile.id);
    if ("error" in idx) continue;
    app.data.idDoc = p.tweak === "manual_id" ? { ...idx, confidence: 0, templateMatch: false } : idx;
    audit(app.id, "Merchant", "Scanned ID", p.tweak === "manual_id" ? "Details typed by hand" : "Read automatically", at(1.5));
    const selfie = storeFile(app.id, "selfie", "image/jpeg", read("selfie-sample.jpg"));
    app.data.selfie = {
      fileId: selfie.id, extraFileIds: [],
      liveness: p.tweak === "liveness_fail" ? { passed: false, method: "active", score: 0.14, detail: "No natural movement between frames. Could be a printed photo or a screen." }
        : p.tweak === "passive" ? { passed: true, method: "passive", score: 0.7, detail: "Photo was uploaded, so we couldn't run the live check." }
        : { passed: true, method: "active", score: 0.93, detail: "Person followed the on-screen prompts and moved naturally." },
      faceMatch: { score: 0.91, passed: true },
    };
    audit(app.id, "Merchant", "Took selfie", p.tweak === "passive" ? "Uploaded photo" : "Live check with prompts", at(2.5));
    if (p.outcome === "draft") { app.step = "shop_photo"; saveApp(app); continue; }
    const prov = PROVINCES.find((x) => x.name === p.province)!;
    const far = p.tweak === "far" ? PROVINCES.find((x) => x.name === "Pursat")! : prov;
    const shop = storeFile(app.id, "shop", "image/jpeg", read("shop-sample.jpg"));
    app.data.shop = p.tweak === "no_location"
      ? { fileId: shop.id, capturedAt: at(4), locationError: "User denied location permission" }
      : { fileId: shop.id, lat: far.lat + (Math.random() - 0.5) * 0.03, lng: far.lng + (Math.random() - 0.5) * 0.03, accuracyM: 12 + Math.random() * 30, capturedAt: at(4) };
    audit(app.id, "Merchant", "Took shop photo", undefined, at(4));
    app.step = "done";
    app.submittedAt = submitted.toISOString();
    audit(app.id, "Merchant", "Submitted application", undefined, app.submittedAt);
    app.checks = runChecks(app);
    const decidedAt = new Date(submitted.getTime() + (p.outcome === "auto" ? 4000 : (2 + Math.random() * 20) * 3600e3)).toISOString();
    const officer = p.daysAgo % 2 ? "Sokny" : "Naro";
    const approve = (by: string) => {
      app.merchantId = "MID" + String(30_000_000 + Math.floor(Math.random() * 60_000_000));
      app.khqr = buildKhqr({ bakongAccountId: p.shop.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 20) + "@demobank", merchantId: app.merchantId, merchantName: p.shop.toUpperCase(), city: p.province.toUpperCase() });
      app.decidedAt = decidedAt; app.decidedBy = by;
    };
    if (p.outcome === "auto") {
      app.status = "auto_approved"; approve("System");
      audit(app.id, "System", "Approved automatically", "All checks passed.", decidedAt);
    } else {
      const n = app.checks.filter((c) => c.status !== "pass").length;
      audit(app.id, "System", "Sent to ops review", `${n} ${n === 1 ? "item needs" : "items need"} a look.`, app.submittedAt);
      if (p.outcome === "review") app.status = "pending_review";
      if (p.outcome === "approved") { app.status = "approved"; approve(officer); audit(app.id, officer, "Opened application", undefined, decidedAt); audit(app.id, officer, "Approved", p.note, decidedAt); }
      if (p.outcome === "rejected") { app.status = "rejected"; app.decidedAt = decidedAt; app.decidedBy = officer; audit(app.id, officer, "Opened application", undefined, decidedAt); audit(app.id, officer, "Rejected", p.note, decidedAt); }
      if (p.outcome === "info") {
        app.status = "info_requested";
        app.data.infoRequest = { items: ["shop_photo"], note: p.note ?? "", requestedBy: officer, requestedAt: decidedAt };
        audit(app.id, officer, "Opened application", undefined, decidedAt);
        audit(app.id, officer, "Asked the merchant for more information", `shop photo · ${p.note}`, decidedAt);
      }
    }
    saveApp(app);
    // keep seeded timestamps, saveApp stamps updated_at with now
    d.prepare("UPDATE applications SET updated_at = ? WHERE id = ?").run(app.decidedAt ?? app.submittedAt, app.id);
  }
}
