import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const row = db().prepare("SELECT value FROM meta WHERE key = 'secret'").get() as { value: string } | undefined;
  if (row) return row.value;
  const s = crypto.randomBytes(32).toString("hex");
  db().prepare("INSERT INTO meta (key, value) VALUES ('secret', ?)").run(s);
  return s;
}

export function sign(payload: object, ttlSec: number) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
  const mac = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verify<T>(token?: string): T | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expect = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (mac.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null;
  const data = JSON.parse(Buffer.from(body, "base64url").toString());
  if (data.exp < Date.now() / 1000) return null;
  return data as T;
}

const MERCHANT_COOKIE = "ekyb_m";
const OPS_COOKIE = "ekyb_ops";
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.SECURE_COOKIES === "1" };

export async function setMerchantSession(phone: string) {
  (await cookies()).set(MERCHANT_COOKIE, sign({ phone }, 60 * 60 * 24 * 30), { ...cookieOpts, maxAge: 60 * 60 * 24 * 30 });
}
export async function merchantSession() {
  return verify<{ phone: string }>((await cookies()).get(MERCHANT_COOKIE)?.value);
}
export async function clearMerchantSession() {
  (await cookies()).delete(MERCHANT_COOKIE);
}

export const OFFICERS = [
    { username: "sokny", name: "Sokny", role: "Ops officer" },
  { username: "naro", name: "Naro", role: "Ops officer" },
];

export async function setOpsSession(username: string) {
  (await cookies()).set(OPS_COOKIE, sign({ username }, 60 * 60 * 12), { ...cookieOpts, maxAge: 60 * 60 * 12 });
}
export async function opsSession() {
  const s = verify<{ username: string }>((await cookies()).get(OPS_COOKIE)?.value);
  return s ? OFFICERS.find((o) => o.username === s.username) ?? null : null;
}
export async function clearOpsSession() {
  (await cookies()).delete(OPS_COOKIE);
}

const CO_COOKIE = "ekyb_co";
/** A co-owner proves the link was opened on their own phone with an SMS code. */
export async function setCoOwnerSession(token: string) {
  (await cookies()).set(CO_COOKIE, sign({ token }, 60 * 60 * 24), { ...cookieOpts, maxAge: 60 * 60 * 24 });
}
export async function coOwnerVerified(token: string) {
  return verify<{ token: string }>((await cookies()).get(CO_COOKIE)?.value)?.token === token;
}

export function hashCode(code: string) {
  return crypto.createHmac("sha256", secret()).update(code).digest("hex");
}
