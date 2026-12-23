import { opsSession } from "@/lib/auth";
import { resetAll } from "@/lib/seed";
import { bad, json } from "@/lib/http";

export async function POST() {
  if (!(await opsSession())) return bad("Sign in.", 401);
  resetAll();
  return json({ ok: true });
}
