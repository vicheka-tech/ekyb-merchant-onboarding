import { clearOpsSession } from "@/lib/auth";
import { json } from "@/lib/http";

export async function POST() {
  await clearOpsSession();
  return json({ ok: true });
}
