import { merchantSession } from "./auth";
import { latestAppForPhone, stepsFor } from "./apps";
import { ownersSource, requiredCoOwners } from "./http";
import type { Application, Step } from "./types";

export async function currentApp() {
  const s = await merchantSession();
  if (!s) return null;
  return latestAppForPhone(s.phone);
}

export type EditItem = "documents" | "extra_document" | "id_scan" | "selfie" | "shop_photo" | "business_info";

export function canEdit(app: Application, item: EditItem) {
  if (app.status === "draft") return true;
  return app.status === "info_requested" && !!app.data.infoRequest?.items.includes(item);
}

/** The bank asked for this again and the merchant has now sent it. Saved, so they can stop halfway. */
export function markSent(app: Application, item: EditItem) {
  const r = app.status === "info_requested" ? app.data.infoRequest : undefined;
  if (r) r.done = [...new Set([...(r.done ?? []), item])];
}

/** Is this step already finished? Used so going back to fix one thing doesn't make you redo the rest. */
export function stepDone(app: Application, s: Step): boolean {
  const d = app.data;
  const kinds = (d.documents ?? []).map((x) => x.kind);
  switch (s) {
    case "business_type": return !!d.businessType;
    case "documents": return d.businessType === "company" ? kinds.includes("moc_certificate") && kinds.includes("patent_certificate") : kinds.length > 0;
    case "confirm_documents": return !!d.documentsConfirmed;
    case "business_info": return !!d.business;
    case "id_scan": return !!d.idDoc;
    case "selfie": return !!d.selfie;
    case "co_owners": return !!d.coOwnersAcknowledged && (ownersSource(app) !== "declared" || !!d.declaredOwners?.length || !!d.noOtherOwners) && requiredCoOwners(app).every((r) => app.coOwners.some((c) => c.name === r.name));
    case "shop_photo": return !!d.shop;
    default: return false;
  }
}

/** Move on from `from` to the next unfinished step (or back to review if the merchant came from there). */
export function advance(app: Application, from: Step) {
  if (app.status !== "draft") return;
  const d = app.data as { returnToReview?: boolean };
  const steps = stepsFor(app.data.businessType);
  if (d.returnToReview && steps.slice(0, -1).every((s) => stepDone(app, s))) {
    d.returnToReview = false;
    app.step = "review";
    return;
  }
  const i = steps.indexOf(from);
  app.step = steps.slice(i + 1).find((s) => s === "review" || !stepDone(app, s)) ?? "review";
}
