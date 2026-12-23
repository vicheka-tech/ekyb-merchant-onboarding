import { currentApp } from "@/lib/merchant";
import { inviteCoOwner, getApp, saveApp, audit } from "@/lib/apps";
import { bad, json, merchantView, origin, requiredCoOwners, ownersSource } from "@/lib/http";
import { normalisePhone } from "@/lib/sms";
import { sameName } from "@/lib/services/registry";
import { db } from "@/lib/db";
import type { Application } from "@/lib/types";

/** Send (or resend) a co-owner their link. If the MOC registry has no record of the company,
 *  the applicant adds each co-owner themselves: name, share and phone. */
export async function POST(req: Request) {
  const app = await currentApp();
  if (!app) return bad("Please sign in again.", 401);
  if (app.status !== "draft" && app.status !== "awaiting_coowners") return bad("You can't change this now.");
  const body = await req.json().catch(() => ({}));
  if (body.remove) return remove(app, String(body.remove));
  const phone = normalisePhone(body.phone);
  const d = app.data;

  let name: string, percent: number;
  if (ownersSource(app) === "declared") {
    name = String(body.name ?? "").trim().replace(/\s+/g, " ").toUpperCase();
    percent = Math.round(Number(body.percent) * 10) / 10;
    if (name.length < 3 || !/^[A-Z][A-Z .'-]+$/.test(name)) return bad("Enter their full name as it is on their ID, in Latin letters.");
    if (!Number.isFinite(percent) || percent < 25 || percent > 100) return bad("Only people who own 25% or more need to verify. Enter a share between 25 and 100.");
    if (d.idDoc?.fullName && sameName(name, d.idDoc.fullName)) return bad(`${name} is the name on the ID you scanned, so that's you. Add the other owners here, not yourself.`);
    const others = (d.declaredOwners ?? []).filter((o) => o.name !== name);
    const total = others.reduce((s, o) => s + o.percent, 0) + percent;
    if (total > 100) return bad(`The shares add up to ${total}%. They can't be more than 100%.`);
    const done = app.coOwners.find((c) => c.name === name && c.status === "completed");
    if (done) return bad("This person has already verified.");
    if (!phone) return bad("Enter their mobile number.");
    if (phone === app.phone) return bad("Use the co-owner's own phone number, not yours.");
    d.declaredOwners = [...others, { name, percent }];
    d.noOtherOwners = false;
    saveApp(app);
    audit(app.id, "Merchant", `Added co-owner ${name} (${percent}%)`, "Not in the MOC registry: entered by the applicant");
  } else {
    const r = requiredCoOwners(app).find((x) => x.name === body.name);
    if (!r) return bad("That person isn't listed as a shareholder.");
    name = r.name; percent = r.percent;
    if (!phone) return bad("Enter their mobile number.");
    if (phone === app.phone) return bad("Use the co-owner's own phone number, not yours.");
  }
  if (requiredCoOwners(app).some((r) => r.name !== name && app.coOwners.some((c) => c.name === r.name && c.phone === phone))) return bad("That number is already used for another co-owner. Each person needs their own phone.");
  inviteCoOwner(app, name, percent, phone, await origin());
  return json({ ok: true, app: merchantView(getApp(app.id)!) });
}

/** Remove a co-owner the applicant added by mistake (only before they verify). */
function remove(app: Application, name: string) {
  if (app.status !== "draft") return bad("You can't change this now.");
  if (ownersSource(app) !== "declared") return bad("These owners come from the Ministry of Commerce and can't be removed.");
  const co = app.coOwners.find((c) => c.name === name);
  if (co?.status === "completed") return bad("This person has already verified.");
  app.data.declaredOwners = (app.data.declaredOwners ?? []).filter((o) => o.name !== name);
  saveApp(app);
  if (co) db().prepare("DELETE FROM co_owners WHERE app_id = ? AND name = ?").run(app.id, name);
  audit(app.id, "Merchant", `Removed co-owner ${name}`);
  return json({ ok: true, app: merchantView(getApp(app.id)!) });
}
