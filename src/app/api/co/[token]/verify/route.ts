import { coOwnerByToken, audit } from "@/lib/apps";
import { setCoOwnerSession } from "@/lib/auth";
import { checkOtp } from "@/lib/otp";
import { bad, json } from "@/lib/http";

export async function POST(req: Request, ctx: RouteContext<"/api/co/[token]/verify">) {
  const { token } = await ctx.params;
  const found = coOwnerByToken(token);
  if (!found) return bad("This link isn't valid.", 404);
  const { code } = await req.json().catch(() => ({}));
  const err = checkOtp(`co:${token}`, code);
  if (err) return bad(err);
  await setCoOwnerSession(token);
  audit(found.appId, `Co-owner ${found.co.name}`, "Opened the link and confirmed their phone by SMS code");
  return json({ ok: true });
}
