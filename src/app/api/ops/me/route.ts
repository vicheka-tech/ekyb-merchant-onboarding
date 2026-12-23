import { opsSession } from "@/lib/auth";
import { bad, dynamicRequest, json } from "@/lib/http";

export async function GET() {
  await dynamicRequest();
  const officer = await opsSession();
  return officer ? json({ officer }) : bad("Sign in.", 401);
}
