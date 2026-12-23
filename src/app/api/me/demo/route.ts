import { currentApp } from "@/lib/merchant";
import { saveApp } from "@/lib/apps";
import { bad, json, merchantView } from "@/lib/http";

/** Demo switches so a presenter can force a failed liveness or face match. */
export async function POST(req: Request) {
  const app = await currentApp();
  if (!app) return bad("Please sign in again.", 401);
  const body = await req.json().catch(() => ({}));
  app.data.demo = { forceLivenessFail: !!body.forceLivenessFail, forceFaceMismatch: !!body.forceFaceMismatch };
  return json({ ok: true, app: merchantView(saveApp(app)) });
}
