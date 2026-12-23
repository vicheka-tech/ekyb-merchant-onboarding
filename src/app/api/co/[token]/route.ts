import { coOwnerByToken, getApp } from "@/lib/apps";
import { bad, dynamicRequest, json, ownersSource } from "@/lib/http";
import { coOwnerVerified } from "@/lib/auth";
import { DEMO } from "@/lib/brand";

export async function GET(_req: Request, ctx: RouteContext<"/api/co/[token]">) {
  await dynamicRequest();
  const { token } = await ctx.params;
  const found = coOwnerByToken(token);
  if (!found) return bad("This link isn't valid. Ask the applicant to send it again.", 404);
  const app = getApp(found.appId)!;
  const business = app.data.documents?.find((d) => d.kind === "moc_certificate")?.businessName ?? app.data.business?.shopName;
  const { co } = found;
  return json({
    name: co.name,
    percent: co.percent,
    status: co.status,
    business,
    fromRegistry: ownersSource(app) === "registry",
    applicant: app.data.idDoc?.fullName,
    idDone: !!co.idData,
    idName: co.idData?.fullName,
    idManual: co.idData ? !co.idData.templateMatch : false,
    selfieDone: !!co.selfie,
    verified: await coOwnerVerified(token),
    maskedPhone: co.phone.replace("+855", "0").replace(/^(\+?\d{3})\d+(\d{3})$/, "$1 *** $2"),
    phone: DEMO ? co.phone : undefined,
  });
}
