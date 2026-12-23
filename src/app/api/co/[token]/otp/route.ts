import { BANK } from "@/lib/brand";
import { coOwnerByToken } from "@/lib/apps";
import { issueOtp } from "@/lib/otp";
import { bad, json } from "@/lib/http";

export async function POST(_req: Request, ctx: RouteContext<"/api/co/[token]/otp">) {
  const { token } = await ctx.params;
  const found = coOwnerByToken(token);
  if (!found) return bad("This link isn't valid.", 404);
  const r = issueOtp(`co:${token}`, found.co.phone, (code) => `${code} is your ${BANK} code to confirm you're a co-owner. Never share it with anyone.`);
  return json({ ok: true, ...r });
}
