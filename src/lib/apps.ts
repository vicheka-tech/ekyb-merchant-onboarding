import { BANK } from "./brand";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db, nowIso, UPLOAD_DIR } from "./db";
import { sha256 } from "./demo";
import { runChecks, needsHuman } from "./risk";
import { buildKhqr } from "./khqr";
import { sendSms, prettyPhone } from "./sms";
import { requiredCoOwners } from "./http";
import type { AppStatus, Application, AuditEntry, CoOwner, Step, BusinessType } from "./types";

type Row = {
  id: string; ref: string; phone: string; status: AppStatus; step: Step; data: string; checks: string;
  merchant_id: string | null; khqr: string | null; created_at: string; updated_at: string;
  submitted_at: string | null; decided_at: string | null; decided_by: string | null;
};
type CoRow = { id: string; app_id: string; token: string; name: string; percent: number; phone: string; status: "invited" | "completed"; id_data: string | null; selfie: string | null; invited_at: string; completed_at: string | null };

const newId = (p: string) => p + "_" + crypto.randomBytes(9).toString("base64url");
export const newToken = () => crypto.randomBytes(18).toString("base64url");

function toCo(r: CoRow): CoOwner {
  return { id: r.id, token: r.token, name: r.name, percent: r.percent, phone: r.phone, status: r.status, idData: r.id_data ? JSON.parse(r.id_data) : undefined, selfie: r.selfie ? JSON.parse(r.selfie) : undefined, invitedAt: r.invited_at, completedAt: r.completed_at ?? undefined };
}

function toApp(r: Row): Application {
  const coOwners = (db().prepare("SELECT * FROM co_owners WHERE app_id = ? ORDER BY invited_at").all(r.id) as CoRow[]).map(toCo);
  return {
    id: r.id, ref: r.ref, phone: r.phone, status: r.status, step: r.step, data: JSON.parse(r.data), checks: JSON.parse(r.checks), coOwners,
    merchantId: r.merchant_id ?? undefined, khqr: r.khqr ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at,
    submittedAt: r.submitted_at ?? undefined, decidedAt: r.decided_at ?? undefined, decidedBy: r.decided_by ?? undefined,
  };
}

export function getApp(id: string) {
  const r = db().prepare("SELECT * FROM applications WHERE id = ?").get(id) as Row | undefined;
  return r ? toApp(r) : null;
}

export function latestAppForPhone(phone: string) {
  const r = db().prepare("SELECT * FROM applications WHERE phone = ? ORDER BY created_at DESC LIMIT 1").get(phone) as Row | undefined;
  return r ? toApp(r) : null;
}

function nextRef() {
  const d = db();
  const row = d.prepare("SELECT value FROM meta WHERE key = 'ref_seq'").get() as { value: string } | undefined;
  const n = (row ? Number(row.value) : 1000) + 1;
  d.prepare("INSERT INTO meta (key, value) VALUES ('ref_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(n));
  return `KYB-${n}`;
}

export function createApp(phone: string, at = nowIso()): Application {
  const id = newId("app");
  db().prepare("INSERT INTO applications (id, ref, phone, status, step, created_at, updated_at) VALUES (?, ?, ?, 'draft', 'business_type', ?, ?)").run(id, nextRef(), phone, at, at);
  audit(id, "Merchant", "Started application");
  return getApp(id)!;
}

export function saveApp(app: Application) {
  db().prepare(
    `UPDATE applications SET status=?, step=?, data=?, checks=?, merchant_id=?, khqr=?, updated_at=?, submitted_at=?, decided_at=?, decided_by=? WHERE id=?`
  ).run(app.status, app.step, JSON.stringify(app.data), JSON.stringify(app.checks), app.merchantId ?? null, app.khqr ?? null, nowIso(), app.submittedAt ?? null, app.decidedAt ?? null, app.decidedBy ?? null, app.id);
  return getApp(app.id)!;
}

export function audit(appId: string, actor: string, action: string, note?: string, at = nowIso()) {
  db().prepare("INSERT INTO audit_log (app_id, actor, action, note, created_at) VALUES (?, ?, ?, ?, ?)").run(appId, actor, action, note ?? null, at);
}

export function auditFor(appId: string) {
  return db().prepare("SELECT id, app_id as appId, actor, action, note, created_at as createdAt FROM audit_log WHERE app_id = ? ORDER BY id").all(appId) as AuditEntry[];
}

// ---------- files ----------
export function storeFile(appId: string, kind: string, mime: string, buf: Buffer) {
  const id = newId("f");
  const sha = sha256(buf);
  fs.writeFileSync(path.join(UPLOAD_DIR, id), buf);
  db().prepare("INSERT INTO files (id, app_id, kind, mime, size, sha256, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, appId, kind, mime, buf.length, sha, nowIso());
  return { id, sha };
}

export function getFile(id: string) {
  const meta = db().prepare("SELECT * FROM files WHERE id = ?").get(id) as { id: string; app_id: string; mime: string; sha256: string } | undefined;
  if (!meta) return null;
  const p = path.join(UPLOAD_DIR, id);
  if (!fs.existsSync(p)) return null;
  return { ...meta, path: p };
}

export function fileSha(id?: string) {
  if (!id) return "";
  return (db().prepare("SELECT sha256 FROM files WHERE id = ?").get(id) as { sha256: string } | undefined)?.sha256 ?? "";
}

// ---------- flow ----------
export function stepsFor(type?: BusinessType): Step[] {
  const s: Step[] = ["business_type"];
  if (type === "registered_shop" || type === "company") s.push("documents", "confirm_documents");
  s.push("business_info", "id_scan", "selfie");
  if (type === "company") s.push("co_owners");
  s.push("shop_photo", "review");
  return s;
}

// ---------- co-owners ----------
export function inviteCoOwner(app: Application, name: string, percent: number, phone: string, origin: string) {
  const existing = app.coOwners.find((c) => c.name === name);
  const token = existing?.token ?? newToken();
  if (existing) {
    db().prepare("UPDATE co_owners SET phone = ?, invited_at = ? WHERE id = ?").run(phone, nowIso(), existing.id);
  } else {
    db().prepare("INSERT INTO co_owners (id, app_id, token, name, percent, phone, status, invited_at) VALUES (?, ?, ?, ?, ?, ?, 'invited', ?)").run(newId("co"), app.id, token, name, percent, phone, nowIso());
  }
  const business = app.data.documents?.find((d) => d.kind === "moc_certificate")?.businessName ?? "your company";
  sendSms(phone, `${BANK}: ${app.data.idDoc?.fullName ?? "A co-owner"} is opening a merchant account for ${business} and needs you to confirm your identity (2 min): ${origin}/co/${token}`);
  audit(app.id, "Merchant", `Invited co-owner ${name} (${percent}%)`, `SMS to ${prettyPhone(phone)}`);
}

export function coOwnerByToken(token: string) {
  const r = db().prepare("SELECT * FROM co_owners WHERE token = ?").get(token) as CoRow | undefined;
  return r ? { co: toCo(r), appId: r.app_id } : null;
}

export function saveCoOwner(co: CoOwner) {
  db().prepare("UPDATE co_owners SET status = ?, id_data = ?, selfie = ?, completed_at = ? WHERE id = ?").run(co.status, co.idData ? JSON.stringify(co.idData) : null, co.selfie ? JSON.stringify(co.selfie) : null, co.completedAt ?? null, co.id);
}

// ---------- decisions ----------
function approve(app: Application, by: string) {
  const merchantId = app.merchantId ?? "MID" + String(Math.floor(10_000_000 + Math.random() * 89_999_999));
  // KHQR only allows Latin letters, so a shop name in Khmer falls back to the name on the papers or ID
  const latin = (s?: string) => (/[a-z0-9]/i.test(s ?? "") ? s : undefined);
  const name = latin(app.data.business?.shopName) || latin(app.data.documents?.[0]?.businessName) || latin(app.data.idDoc?.fullName) || "MERCHANT";
  const handle = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 20);
  app.merchantId = merchantId;
  app.khqr = buildKhqr({ bakongAccountId: `${handle}@demobank`, merchantId, merchantName: name.toUpperCase(), city: (app.data.business?.province ?? "Phnom Penh").toUpperCase() });
  app.decidedAt = nowIso();
  app.decidedBy = by;
}

/** Forget invites for people who no longer need to verify (business type, certificate or ID changed since). */
export function dropOldCoOwners(app: Application) {
  const names = requiredCoOwners(app).map((r) => r.name);
  for (const c of app.coOwners.filter((x) => !names.includes(x.name))) db().prepare("DELETE FROM co_owners WHERE id = ?").run(c.id);
  app.coOwners = app.coOwners.filter((c) => names.includes(c.name));
}

/** Runs all checks; decides automatically when the application is clean. */
export function evaluate(app: Application, origin?: string): Application {
  app.checks = runChecks(app);
  const pendingCo = app.coOwners.some((c) => c.status !== "completed");
  const otherFails = app.checks.some((c) => c.status === "fail" && !c.key.startsWith("co_"));
  if (pendingCo && !otherFails) {
    app.status = "awaiting_coowners";
  } else if (!needsHuman(app.checks)) {
    app.status = "auto_approved";
    approve(app, "System");
    audit(app.id, "System", "Approved automatically", "All checks passed.");
    sendSms(app.phone, `${BANK}: Good news! Your merchant account is open. Merchant ID ${app.merchantId}. Your KHQR code is ready${origin ? `: ${origin}/apply` : "."}`);
  } else {
    app.status = "pending_review";
    const n = app.checks.filter((c) => c.status !== "pass").length;
    audit(app.id, "System", "Sent to ops review", `${n} ${n === 1 ? "item needs" : "items need"} a look.`);
  }
  return saveApp(app);
}

export function decide(app: Application, officer: string, action: "approve" | "reject" | "request_info", note: string, items: NonNullable<Application["data"]["infoRequest"]>["items"] = [], origin = "") {
  if (action === "approve") {
    app.status = "approved";
    approve(app, officer);
    audit(app.id, officer, "Approved", note);
    sendSms(app.phone, `${BANK}: Your merchant account is approved. Merchant ID ${app.merchantId}. Open ${origin}/apply to get your KHQR code.`);
  } else if (action === "reject") {
    app.status = "rejected";
    app.decidedAt = nowIso();
    app.decidedBy = officer;
    audit(app.id, officer, "Rejected", note);
    sendSms(app.phone, `${BANK}: Thank you for applying. We're unable to open a merchant account for you at this time. Questions? Call 023 999 999.`);
  } else {
    app.status = "info_requested";
    app.data.infoRequest = { items, note, requestedBy: officer, requestedAt: nowIso() };
    audit(app.id, officer, "Asked the merchant for more information", [items.map(labelItem).join(", "), note].filter(Boolean).join(" · "));
    sendSms(app.phone, `${BANK}: We need one more thing to finish your merchant application. Open ${origin}/apply to continue.`);
  }
  return saveApp(app);
}

export const labelItem = (i: string) =>
  ({ documents: "business documents", extra_document: "an extra document", id_scan: "ID scan", selfie: "selfie", shop_photo: "shop photo", business_info: "business details" })[i] ?? i;

export function listApps(filter?: { status?: string; q?: string }) {
  let sql = "SELECT * FROM applications WHERE status != 'draft'";
  const args: string[] = [];
  if (filter?.status && filter.status !== "all") {
    if (filter.status === "needs_action") sql += " AND status IN ('pending_review')";
    else { sql += " AND status = ?"; args.push(filter.status); }
  }
  sql += " ORDER BY COALESCE(submitted_at, created_at) DESC LIMIT 500";
  let apps = (db().prepare(sql).all(...args) as Row[]).map(toApp);
  if (filter?.q) {
    const q = filter.q.trim().toLowerCase();
    // Phone numbers: "012 345 678", "012345678" and "+85512345678" all find the same merchant
    const digits = /^[\d\s+()-]+$/.test(q) ? q.replace(/\D/g, "").replace(/^(855|0)/, "") : "";
    apps = apps.filter((a) => [a.ref, a.phone, a.data.business?.shopName, a.data.idDoc?.fullName, a.data.documents?.[0]?.businessName].some((v) => v?.toLowerCase().includes(q)) || (digits.length > 2 && a.phone.includes(digits)));
  }
  return apps;
}

export function stats() {
  const d = db();
  const rows = d.prepare("SELECT status, COUNT(*) as n FROM applications GROUP BY status").all() as { status: AppStatus; n: number }[];
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Record<string, number>;
  const daily = d.prepare(`SELECT substr(submitted_at, 1, 10) as day, COUNT(*) as submitted, SUM(CASE WHEN status='auto_approved' THEN 1 ELSE 0 END) as auto FROM applications WHERE submitted_at IS NOT NULL AND submitted_at >= ? GROUP BY day ORDER BY day`).all(new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10)) as { day: string; submitted: number; auto: number }[];
  const times = d.prepare("SELECT created_at, submitted_at FROM applications WHERE submitted_at IS NOT NULL").all() as { created_at: string; submitted_at: string }[];
  const mins = times.map((t) => (new Date(t.submitted_at).getTime() - new Date(t.created_at).getTime()) / 60000).filter((m) => m > 0 && m < 24 * 60).sort((a, b) => a - b);
  const decided = d.prepare("SELECT status, submitted_at, decided_at FROM applications WHERE decided_at IS NOT NULL AND submitted_at IS NOT NULL AND status IN ('approved','rejected')").all() as { submitted_at: string; decided_at: string }[];
  const hrs = decided.map((t) => (new Date(t.decided_at).getTime() - new Date(t.submitted_at).getTime()) / 3600e3).filter((h) => h >= 0).sort((a, b) => a - b);
  const submitted = (by.auto_approved ?? 0) + (by.pending_review ?? 0) + (by.approved ?? 0) + (by.rejected ?? 0) + (by.info_requested ?? 0) + (by.awaiting_coowners ?? 0);
  return {
    submitted,
    autoApproved: by.auto_approved ?? 0,
    waiting: by.pending_review ?? 0,
    infoRequested: by.info_requested ?? 0,
    awaitingCoOwners: by.awaiting_coowners ?? 0,
    approved: by.approved ?? 0,
    rejected: by.rejected ?? 0,
    inProgress: by.draft ?? 0,
    medianReviewHours: hrs.length ? Math.round(hrs[Math.floor(hrs.length / 2)] * 10) / 10 : null,
    medianMinutes: mins.length ? Math.round(mins[Math.floor(mins.length / 2)] * 10) / 10 : null,
    daily,
  };
}
