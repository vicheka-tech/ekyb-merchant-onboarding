import { opsSession } from "@/lib/auth";
import { getApp, decide } from "@/lib/apps";
import { bad, json, origin } from "@/lib/http";

const ITEMS = ["documents", "extra_document", "id_scan", "selfie", "shop_photo", "business_info"] as const;

export async function POST(req: Request, ctx: RouteContext<"/api/ops/applications/[id]/decision">) {
  const officer = await opsSession();
  if (!officer) return bad("Sign in.", 401);
  const { id } = await ctx.params;
  const app = getApp(id);
  if (!app) return bad("Not found.", 404);
  if (!["pending_review", "awaiting_coowners", "info_requested"].includes(app.status)) return bad("This application has already been decided.");
  const { action, note = "", items = [] } = await req.json().catch(() => ({}));
  if (!["approve", "reject", "request_info"].includes(action)) return bad("Unknown action.");
  if (action === "approve" && app.checks.some((c) => c.status === "fail") && !String(note).trim()) return bad("Some checks failed. Say why it's OK to approve anyway.");
  if (action === "reject" && !String(note).trim()) return bad("Add a reason for the rejection. The merchant won't see it.");
  const picked = (items as string[]).filter((i): i is (typeof ITEMS)[number] => (ITEMS as readonly string[]).includes(i));
  if (action === "request_info" && !picked.length) return bad("Pick what the merchant should send again.");
  const saved = decide(app, officer.name, action, String(note).slice(0, 1000), picked, await origin());
  return json({ ok: true, status: saved.status });
}
