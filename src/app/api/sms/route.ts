import { smsFor, allSms } from "@/lib/sms";
import { bad, dynamicRequest, json } from "@/lib/http";
import { DEMO } from "@/lib/brand";

/** Simulated phone inbox. In a real build this is the SMS gateway; here it powers the on-screen "phone". */
export async function GET(req: Request) {
  await dynamicRequest();
  if (!DEMO) return bad("Not available.", 404);
  const url = new URL(req.url);
  const phone = url.searchParams.get("phone");
  const since = Number(url.searchParams.get("since") ?? 0);
  return json({ messages: phone ? smsFor(phone, since) : allSms() });
}
