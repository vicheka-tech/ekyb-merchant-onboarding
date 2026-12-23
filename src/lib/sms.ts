/** Pretend SMS gateway: messages land in an outbox shown in the on-screen "phone" and /dev/sms. */
import { db, nowIso } from "./db";

export function sendSms(phone: string, body: string) {
  db().prepare("INSERT INTO sms_outbox (phone, body, created_at) VALUES (?, ?, ?)").run(phone, body, nowIso());
}

export function smsFor(phone: string, sinceId = 0) {
  return db().prepare("SELECT id, phone, body, created_at as createdAt FROM sms_outbox WHERE phone = ? AND id > ? ORDER BY id DESC LIMIT 20").all(phone, sinceId) as { id: number; phone: string; body: string; createdAt: string }[];
}

export function allSms(limit = 100) {
  return db().prepare("SELECT id, phone, body, created_at as createdAt FROM sms_outbox ORDER BY id DESC LIMIT ?").all(limit) as { id: number; phone: string; body: string; createdAt: string }[];
}

export function normalisePhone(raw: string): string | null {
  const s = (raw || "").trim();
  let d = s.replace(/\D/g, "");
  const international = s.startsWith("+") || s.startsWith("00");
  if (s.startsWith("00")) d = d.slice(2);
  if (international && !d.startsWith("855")) {
    // Any other country: keep it in international format (+ and 7 to 15 digits)
    return /^[1-9]\d{6,14}$/.test(d) ? "+" + d : null;
  }
  // Cambodia: +855 12 345 678, 855..., or 012 345 678
  if (d.startsWith("855")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  if (!/^[1-9]\d{7,8}$/.test(d)) return null;
  return "+855" + d;
}

export function prettyPhone(p: string) {
  const d = p.replace("+855", "0");
  return d.replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");
}
