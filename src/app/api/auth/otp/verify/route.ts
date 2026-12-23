import { setMerchantSession } from "@/lib/auth";
import { checkOtp } from "@/lib/otp";
import { normalisePhone } from "@/lib/sms";
import { createApp, latestAppForPhone, audit } from "@/lib/apps";
import { bad, json } from "@/lib/http";

export async function POST(req: Request) {
  const { phone: raw, code } = await req.json().catch(() => ({}));
  const phone = normalisePhone(raw);
  if (!phone) return bad("Enter your phone number again.");
  const err = checkOtp(phone, code);
  if (err) return bad(err);
  await setMerchantSession(phone);
  let app = latestAppForPhone(phone);
  const resumed = !!app;
  if (!app || app.status === "rejected") app = createApp(phone);
  else audit(app.id, "Merchant", "Signed in again", app.status === "draft" ? `Resumed at step: ${app.step.replace(/_/g, " ")}` : undefined);
  return json({ ok: true, resumed: resumed && app.step !== "business_type" });
}
