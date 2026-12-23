import { BANK } from "@/lib/brand";
import { issueOtp } from "@/lib/otp";
import { normalisePhone } from "@/lib/sms";
import { bad, json } from "@/lib/http";

export async function POST(req: Request) {
  const { phone: raw } = await req.json().catch(() => ({}));
  const phone = normalisePhone(raw);
 if (!phone) return bad("That phone number doesn't look right. Check the country code and the number.");
  const r = issueOtp(phone, phone, (code) => `${code} is your ${BANK} merchant sign-in code. It expires in 5 minutes. Never share it with anyone.`);
  return json({ ok: true, phone, ...r });
}
