import { currentApp, advance, canEdit, stepDone, markSent } from "@/lib/merchant";
import { saveApp, stepsFor, evaluate, audit, dropOldCoOwners } from "@/lib/apps";
import { bad, json, merchantView, origin, requiredCoOwners, ownersSource } from "@/lib/http";
import { PROVINCES } from "@/lib/services/geo";
import type { BusinessType, Step } from "@/lib/types";

const TYPES: BusinessType[] = ["individual", "registered_shop", "company"];

export async function POST(req: Request) {
  const app = await currentApp();
  if (!app) return bad("Please sign in again.", 401);
  const body = await req.json().catch(() => ({}));
  const d = app.data as typeof app.data & { returnToReview?: boolean };

  switch (body.action) {
    case "set_business_type": {
      if (app.status !== "draft") return bad("Your application is already submitted.");
      if (!TYPES.includes(body.businessType)) return bad("Pick a business type.");
      if (d.businessType !== body.businessType) {
        d.businessType = body.businessType;
        d.documents = [];
        d.documentsConfirmed = false;
        d.returnToReview = false;
        audit(app.id, "Merchant", "Chose business type", body.businessType.replace("_", " "));
      }
      advance(app, "business_type");
      break;
    }
    case "confirm_documents": {
      if (!canEdit(app, "documents")) return bad("You can't change this now.");
      const kinds = (d.documents ?? []).map((x) => x.kind);
      if (d.businessType === "company" && !(kinds.includes("moc_certificate") && kinds.includes("patent_certificate")))
        return bad("Upload both your MOC certificate and your patent certificate.");
      if (d.businessType === "registered_shop" && kinds.length === 0) return bad("Upload your patent certificate or MOC registration.");
      d.documentsConfirmed = true;
      markSent(app, "documents");
      if (app.step === "documents") app.step = "confirm_documents";
      advance(app, "confirm_documents");
      break;
    }
    case "documents_uploaded": {
      if (app.step === "documents") app.step = "confirm_documents";
      break;
    }
    case "save_business": {
      if (!canEdit(app, "business_info")) return bad("You can't change this now.");
      const b = body.business ?? {};
      const vol = Number(b.monthlyVolumeUsd);
      if (!b.shopName?.trim()) return bad("Tell us your shop name.");
      if (!b.category) return bad("Pick what you sell.");
      if (!PROVINCES.some((p) => p.name === b.province)) return bad("Pick your province.");
      if (!b.address?.trim()) return bad("Tell us where the shop is.");
      if (!Number.isFinite(vol) || vol < 0) return bad("Pick roughly how much money goes through the shop each month.");
      d.business = { shopName: b.shopName.trim().slice(0, 80), category: b.category, description: (b.description ?? "").slice(0, 300), monthlyVolumeUsd: vol, province: b.province, address: b.address.trim().slice(0, 200) };
      markSent(app, "business_info");
      advance(app, "business_info");
      break;
    }
    case "ack_coowners": {
      const missing = requiredCoOwners(app).filter((r) => !app.coOwners.some((c) => c.name === r.name));
      if (missing.length) return bad(`Send a link to ${missing.map((m) => m.name).join(" and ")} first.`);
      if (ownersSource(app) === "declared") {
        const declared = d.declaredOwners ?? [];
        if (!declared.length && body.none !== true) return bad("Add anyone who owns 25% or more, or tick that nobody else does.");
        d.noOtherOwners = !declared.length;
      }
      d.coOwnersAcknowledged = true;
      advance(app, "co_owners");
      break;
    }
    case "goto": {
      const steps = stepsFor(d.businessType);
      const to = body.step as Step;
      if (app.status !== "draft" || !steps.includes(to)) return bad("Can't go there.");
      if (steps.indexOf(to) > steps.indexOf(app.step)) return bad("Finish this step first.");
      d.returnToReview = app.step === "review" && to !== "review";
      app.step = to;
      break;
    }
    case "resume": {
      // Came back to a step that's already done: carry on without redoing it
      if (app.status !== "draft") return bad("Already submitted.");
      if (!stepDone(app, app.step)) return bad("Finish this step first.");
      advance(app, app.step);
      break;
    }
    case "submit": {
      if (app.status !== "draft") return bad("Already submitted.");
      const missing: string[] = [];
      if (!d.businessType) missing.push("business type");
      if (d.businessType !== "individual" && !d.documentsConfirmed) missing.push("business documents");
      if (!d.business) missing.push("business details");
      if (!d.idDoc) missing.push("ID scan");
      if (!d.selfie) missing.push("selfie");
      if (!d.shop) missing.push("shop photo");
      if (d.businessType === "company" && !stepDone(app, "co_owners")) missing.push("co-owners");
      if (missing.length) return bad(`Please finish: ${missing.join(", ")}.`);
      dropOldCoOwners(app);
      app.submittedAt = new Date().toISOString();
      app.step = "done";
      audit(app.id, "Merchant", "Submitted application");
      const res = evaluate(app, await origin());
      return json({ ok: true, app: merchantView(res) });
    }
    case "send_info": {
      if (app.status !== "info_requested") return bad("Nothing to send.");
      if (d.infoRequest?.items.some((i) => !d.infoRequest!.done?.includes(i))) return bad("Please finish everything on the list first.");
      app.status = "pending_review";
      app.checks = (await import("@/lib/risk")).runChecks(app);
      audit(app.id, "Merchant", "Sent the requested information");
      break;
    }
    default:
      return bad("Unknown action.");
  }
  const saved = saveApp(app);
  return json({ ok: true, app: merchantView(saved) });
}
