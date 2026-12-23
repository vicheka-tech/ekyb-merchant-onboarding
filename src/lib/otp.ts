import crypto from "node:crypto";
import { db } from "./db";
import { hashCode } from "./auth";
import { sendSms } from "./sms";

const RESEND_SECONDS = 30;

/** Issue a 6-digit code for `key`, texted to `phone`. Throttled to one per 30 s. */
export function issueOtp(key: string, phone: string, message: (code: string) => string) {
  const now = Date.now();
  const existing = db().prepare("SELECT last_sent_at FROM otps WHERE phone = ?").get(key) as { last_sent_at: number } | undefined;
  if (existing && now - existing.last_sent_at < RESEND_SECONDS * 1000) {
    return { retryIn: Math.ceil((RESEND_SECONDS * 1000 - (now - existing.last_sent_at)) / 1000), throttled: true };
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  db().prepare(
    "INSERT INTO otps (phone, code_hash, expires_at, attempts, last_sent_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(phone) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, last_sent_at=excluded.last_sent_at"
  ).run(key, hashCode(code), now + 5 * 60_000, now);
  sendSms(phone, message(code));
  return { retryIn: RESEND_SECONDS, throttled: false };
}

/** Returns null when the code is right, otherwise a message for the person. */
export function checkOtp(key: string, code: string): string | null {
  if (!/^\d{6}$/.test(code ?? "")) return "Enter the 6-digit code.";
  const row = db().prepare("SELECT * FROM otps WHERE phone = ?").get(key) as { code_hash: string; expires_at: number; attempts: number } | undefined;
  if (!row) return "Request a new code.";
  if (row.expires_at < Date.now()) return "That code has expired. Tap “Send a new code”.";
  if (row.attempts >= 5) return "Too many tries. Tap “Send a new code”.";
  if (!crypto.timingSafeEqual(Buffer.from(hashCode(code)), Buffer.from(row.code_hash))) {
    db().prepare("UPDATE otps SET attempts = attempts + 1 WHERE phone = ?").run(key);
    const left = 4 - row.attempts;
    return `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`;
  }
  db().prepare("DELETE FROM otps WHERE phone = ?").run(key);
  return null;
}
