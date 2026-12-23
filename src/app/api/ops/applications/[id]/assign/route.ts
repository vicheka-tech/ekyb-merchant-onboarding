import { opsSession } from "@/lib/auth";
import { getApp, saveApp, audit } from "@/lib/apps";
import { bad, json } from "@/lib/http";

/** "Assign to me" so two officers don't work the same case. */
export async function POST(req: Request, ctx: RouteContext<"/api/ops/applications/[id]/assign">) {
  const officer = await opsSession();
  if (!officer) return bad("Sign in.", 401);
  const { id } = await ctx.params;
  const app = getApp(id);
  if (!app) return bad("Not found.", 404);
  const { release } = await req.json().catch(() => ({}));
  if (release) {
    if (app.data.assignedTo?.name !== officer.name) return bad("Only the assigned officer can release this.");
    app.data.assignedTo = undefined;
    audit(id, officer.name, "Released the application");
  } else {
    const prev = app.data.assignedTo?.name;
    app.data.assignedTo = { name: officer.name, at: new Date().toISOString() };
    audit(id, officer.name, prev && prev !== officer.name ? `Took over the application from ${prev}` : "Assigned the application to themselves");
  }
  saveApp(app);
  return json({ ok: true });
}
