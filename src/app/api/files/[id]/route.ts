import fs from "node:fs";
import { getFile, coOwnerByToken } from "@/lib/apps";
import { opsSession, coOwnerVerified } from "@/lib/auth";
import { currentApp } from "@/lib/merchant";
import { dynamicRequest } from "@/lib/http";

export async function GET(req: Request, ctx: RouteContext<"/api/files/[id]">) {
  await dynamicRequest();
  const { id } = await ctx.params;
  const f = getFile(id);
  if (!f) return new Response("Not found", { status: 404 });
  let allowed = !!(await opsSession());
  if (!allowed) allowed = (await currentApp())?.id === f.app_id;
  if (!allowed) {
    const t = new URL(req.url).searchParams.get("co");
    allowed = !!t && coOwnerByToken(t)?.appId === f.app_id && (await coOwnerVerified(t));
  }
  if (!allowed) return new Response("Forbidden", { status: 403 });
  return new Response(fs.readFileSync(f.path), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=3600" } });
}
