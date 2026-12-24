import { smsFor, allSms } from "@/lib/sms";
import { bad, dynamicRequest, json } from "@/lib/http";
import { DEMO } from "@/lib/brand";
import { opsSession } from "@/lib/auth";

/** Simulated phone inbox. In a real build this is the SMS gateway; here it powers the on-screen "phone". */
export async function GET(req: Request) {
  await dynamicRequest();
  if (!DEMO) return bad("Not available.", 404);
  const url = new URL(req.url);
  const phone = url.searchParams.get("phone");
  const since = Number(url.searchParams.get("since") ?? 0);
  if (phone) return json({ messages: smsFor(phone, since) });
  // The full list holds everyone's sign-in codes and co-owner links, so it's for officers only
  if (!(await opsSession())) return bad("Sign in to the ops console to see all messages.", 401);
  return json({ messages: allSms() });
}
