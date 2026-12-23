import { opsSession } from "@/lib/auth";
import { stats } from "@/lib/apps";
import { bad, dynamicRequest, json } from "@/lib/http";

export async function GET() {
  await dynamicRequest();
  if (!(await opsSession())) return bad("Sign in.", 401);
  return json(stats());
}
