import { currentApp, advance, canEdit, markSent, type EditItem } from "@/lib/merchant";
import { saveApp, storeFile, getFile, fileSha, audit } from "@/lib/apps";
import { bad, json, merchantView } from "@/lib/http";
import { readBusinessDocument, readIdDocument, manualDocExtraction, manualIdExtraction } from "@/lib/services/ocr";
import { readMrz, mrzFor } from "@/lib/services/mrz";
import { readCertificate, certificateFor } from "@/lib/services/certificate-reader";
import { evaluateLiveness, faceMatchScore, FACE_MATCH_THRESHOLD } from "@/lib/services/face";
import type { DocKind } from "@/lib/types";

const MAX = 8 * 1024 * 1024;
const ITEM: Record<string, EditItem> = { moc_certificate: "documents", patent_certificate: "documents", id: "id_scan", selfie: "selfie", shop: "shop_photo", extra: "extra_document" };

export async function POST(req: Request) {
  const app = await currentApp();
  if (!app) return bad("Please sign in again.", 401);
  const form = await req.formData();
  const kind = String(form.get("kind") ?? "");
  if (!ITEM[kind]) return bad("Unknown upload.");
  if (!canEdit(app, ITEM[kind])) return bad("You can't change this now.");

  // Either a new file, or a reference to one already uploaded (when typing details by hand)
  let fileId = String(form.get("fileId") ?? "");
  let sha = "";
  let bytes: Buffer | null = null;
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX) return bad("That file is too big. Please use a photo under 8 MB.");
    if (file.type === "application/pdf") return bad("Please upload a photo, not a PDF. If you only have a PDF, take a screenshot of it.");
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return bad("Please upload a photo (JPG or PNG).");
    bytes = Buffer.from(await file.arrayBuffer());
    const stored = storeFile(app.id, kind, file.type, bytes);
    fileId = stored.id;
    sha = stored.sha;
  } else if (fileId) {
    const f = getFile(fileId);
    if (!f || f.app_id !== app.id) return bad("Upload the photo again.");
    sha = f.sha256;
  } else return bad("Add a photo first.");

  const manual = form.get("manual") ? JSON.parse(String(form.get("manual"))) : null;
  const d = app.data;

  if (kind === "moc_certificate" || kind === "patent_certificate") {
    const r = manual ? manualDocExtraction(kind as DocKind, fileId, manual) : readBusinessDocument(kind as DocKind, sha, fileId);
    if ("error" in r) {
      // Not one of our sample papers: read the English text on the real certificate
      const prefill = r.code === "unreadable" && bytes ? await readCertificate(kind as DocKind, fileId, bytes) : null;
      return json({ ok: false, readError: r.error, code: r.code, fileId, prefill });
    }
    const read = manual ? certificateFor(fileId) : null;
    const keys = kind === "patent_certificate" ? (["businessName", "taxId", "owner"] as const) : (["businessName", "registrationNumber"] as const);
    if (read && keys.every((k) => read[k] && read[k] === r[k])) r.readFrom = "ocr";
    d.documents = [...(d.documents ?? []).filter((x) => x.kind !== kind), r];
    d.documentsConfirmed = false;
    audit(app.id, "Merchant", `Uploaded ${kind === "moc_certificate" ? "MOC certificate" : "patent certificate"}`, r.readFrom ? "Read from the photo, confirmed by the merchant" : manual ? "Details typed by hand" : "Read automatically");
  } else if (kind === "id") {
    const r = manual ? manualIdExtraction(fileId, manual) : readIdDocument(sha, fileId);
    if ("error" in r) {
      // Not one of our sample cards: read the machine-readable lines on the real card
      const prefill = r.code === "unreadable" && bytes ? await readMrz(fileId, bytes) : null;
      return json({ ok: false, readError: r.error, code: r.code, fileId, prefill });
    }
    const read = manual ? mrzFor(fileId) : null;
    if (read && (["fullName", "idNumber", "dob", "expiry"] as const).every((k) => !read[k] || read[k] === r[k])) {
      r.readFrom = "mrz";
      r.sex = read.sex;
    }
    if (app.status !== "draft" && d.idDoc?.fullName && r.fullName) {
      const first = d.idChangedFrom ?? d.idDoc.fullName; // always compare with the ID they first applied with
      d.idChangedFrom = first === r.fullName ? undefined : first;
    }
    d.idDoc = r;
    if (d.selfie) d.selfie.faceMatch = scoreFace(fileSha(d.selfie.fileId), sha, d.demo?.forceFaceMismatch);
    audit(app.id, "Merchant", "Scanned ID", r.readFrom ? "Read from the machine-readable lines" : manual ? "Details typed by hand" : "Read automatically");
    advance(app, "id_scan");
  } else if (kind === "selfie") {
    const frames = form.getAll("frame").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
    const extra = [];
    for (const f of frames) extra.push(storeFile(app.id, "selfie_frame", f.type || "image/jpeg", Buffer.from(await f.arrayBuffer())).id);
    const method = form.get("method") === "active" ? "active" : "passive";
    const liveness = evaluateLiveness({ method, motion: Number(form.get("motion") ?? 0), frames: extra.length + 1, forceFail: d.demo?.forceLivenessFail });
    const faceMatch = scoreFace(sha, fileSha(d.idDoc?.fileId), d.demo?.forceFaceMismatch);
    d.selfie = { fileId, extraFileIds: extra, liveness, faceMatch };
    audit(app.id, "Merchant", "Took selfie", liveness.method === "active" ? "Live check with prompts" : "Uploaded photo");
    advance(app, "selfie");
  } else if (kind === "extra") {
    d.extraDocs = [...(d.extraDocs ?? []), { fileId, uploadedAt: new Date().toISOString() }];
    audit(app.id, "Merchant", "Uploaded an extra document");
  } else if (kind === "shop") {
    const lat = form.get("lat") ? Number(form.get("lat")) : undefined;
    const lng = form.get("lng") ? Number(form.get("lng")) : undefined;
    d.shop = {
      fileId,
      lat: Number.isFinite(lat) ? lat : undefined,
      lng: Number.isFinite(lng) ? lng : undefined,
      accuracyM: form.get("accuracy") ? Number(form.get("accuracy")) : undefined,
      capturedAt: new Date().toISOString(),
      locationError: form.get("locationError") ? String(form.get("locationError")).slice(0, 200) : undefined,
    };
    audit(app.id, "Merchant", "Took shop photo", d.shop.lat != null ? `Location ${d.shop.lat.toFixed(5)}, ${d.shop.lng!.toFixed(5)}` : "No location");
    advance(app, "shop_photo");
  }
  if (ITEM[kind] !== "documents") markSent(app, ITEM[kind]); // documents count once they confirm the details
  const saved = saveApp(app);
  return json({ ok: true, app: merchantView(saved) });
}

function scoreFace(selfieSha: string, idSha: string, force?: boolean) {
  const score = faceMatchScore(selfieSha, idSha, force);
  return { score, passed: score >= FACE_MATCH_THRESHOLD };
}
