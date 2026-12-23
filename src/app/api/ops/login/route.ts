import { OFFICERS, setOpsSession } from "@/lib/auth";
import { bad, json } from "@/lib/http";

export async function POST(req: Request) {
  // Never fall back to a built-in password: the code may be public
  const expected = process.env.OPS_PASSWORD;
  if (!expected) return bad("Ops sign-in isn't set up. Add OPS_PASSWORD to the .env.local file, then restart the app.", 503);
  const { username, password } = await req.json().catch(() => ({}));
  const officer = OFFICERS.find((o) => o.username === String(username ?? "").trim().toLowerCase());
  if (!officer || password !== expected) return bad("Wrong username or password.", 401);
  await setOpsSession(officer.username);
  return json({ ok: true, officer });
}
