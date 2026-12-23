import { clearMerchantSession } from "@/lib/auth";
import { json } from "@/lib/http";

export async function POST() {
  await clearMerchantSession();
  return json({ ok: true });
}
