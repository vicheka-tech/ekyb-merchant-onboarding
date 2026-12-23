import { opsSession } from "@/lib/auth";
import { getApp, auditFor, audit } from "@/lib/apps";
import { bad, dynamicRequest, json, requiredCoOwners } from "@/lib/http";
import { lookupCompany } from "@/lib/services/registry";
import { PROVINCES } from "@/lib/services/geo";

export async function GET(req: Request, ctx: RouteContext<"/api/ops/applications/[id]">) {
  await dynamicRequest();
  const officer = await opsSession();
  if (!officer) return bad("Sign in.", 401);
  const { id } = await ctx.params;
  const app = getApp(id);
  if (!app) return bad("Not found.", 404);
  const log = auditFor(id);
  const last = log[log.length - 1];
  const poll = new URL(req.url).searchParams.has("poll");
  if (!poll && !(last?.actor === officer.name && last.action === "Opened application")) audit(id, officer.name, "Opened application");
  const moc = app.data.documents?.find((d) => d.kind === "moc_certificate");
  return json({
    officer,
    app,
    audit: auditFor(id),
    company: lookupCompany(moc?.registrationNumber),
    requiredCoOwners: requiredCoOwners(app),
    province: PROVINCES.find((p) => p.name === app.data.business?.province) ?? null,
  });
}
