import { coOwnerByToken, getApp, saveCoOwner, evaluate, audit, saveApp } from "@/lib/apps";
import { runChecks } from "@/lib/risk";
import { coOwnerVerified } from "@/lib/auth";
import { bad, json, origin } from "@/lib/http";

export async function POST(_req: Request, ctx: RouteContext<"/api/co/[token]/complete">) {
  const { token } = await ctx.params;
  const found = coOwnerByToken(token);
  if (!found) return bad("This link isn't valid.", 404);
  if (!(await coOwnerVerified(token))) return bad("Confirm your phone number first.", 401);
  const { co, appId } = found;
  if (!co.idData || !co.selfie) return bad("Scan your ID and take a selfie first.");
  if (co.status !== "completed") {
    co.status = "completed";
    co.completedAt = new Date().toISOString();
    saveCoOwner(co);
    audit(appId, `Co-owner ${co.name}`, "Finished verification");
  }
  const app = getApp(appId)!;
  // Once the merchant has submitted and every co-owner is done, run the checks and decide.
  if (app.status === "awaiting_coowners" && app.coOwners.every((c) => c.status === "completed")) evaluate(app, await origin());
  else if (["pending_review", "info_requested"].includes(app.status)) {
    // Already with ops: refresh the checks so the officer sees the co-owner's result
    app.checks = runChecks(app);
    saveApp(app);
  }
  return json({ ok: true });
}
