import { currentApp } from "@/lib/merchant";
import { dynamicRequest, json, merchantView } from "@/lib/http";

export async function GET() {
  await dynamicRequest();
  const app = await currentApp();
  if (!app) return json({ signedIn: false });
  return json({ signedIn: true, app: merchantView(app) });
}
