import { coOwnerByToken, getApp, saveCoOwner, storeFile, getFile, fileSha, audit } from "@/lib/apps";
import { coOwnerVerified } from "@/lib/auth";
import { bad, json } from "@/lib/http";
import { readIdDocument, manualIdExtraction } from "@/lib/services/ocr";
import { readMrz, mrzFor } from "@/lib/services/mrz";
import { evaluateLiveness, faceMatchScore, FACE_MATCH_THRESHOLD } from "@/lib/services/face";

export async function POST(req: Request, ctx: RouteContext<"/api/co/[token]/upload">) {
  const { token } = await ctx.params;
  const found = coOwnerByToken(token);
  if (!found) return bad("This link isn't valid.", 404);
  if (!(await coOwnerVerified(token))) return bad("Confirm your phone number first.", 401);
  const { co, appId } = found;
  if (co.status === "completed") return bad("You've already finished. Thank you!");
  const app = getApp(appId)!;
  const form = await req.formData();
  const kind = String(form.get("kind"));
  let fileId = String(form.get("fileId") ?? "");
  let sha = "";
  let bytes: Buffer | null = null;
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 8 * 1024 * 1024) return bad("That file is too big.");
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return bad("Please upload a photo (JPG or PNG).");
    bytes = Buffer.from(await file.arrayBuffer());
    const s = storeFile(appId, `coowner_${kind}`, file.type || "image/jpeg", bytes);
    fileId = s.id; sha = s.sha;
  } else if (fileId) {
    const f = getFile(fileId);
    if (!f || f.app_id !== appId) return bad("Upload the photo again.");
    sha = f.sha256;
  } else return bad("Add a photo first.");

  if (kind === "id") {
    const manual = form.get("manual") ? JSON.parse(String(form.get("manual"))) : null;
    const r = manual ? manualIdExtraction(fileId, manual) : readIdDocument(sha, fileId);
    if ("error" in r) {
      // Not a sample card: read the machine-readable lines on the real card, like the applicant's ID
      const prefill = r.code === "unreadable" && bytes ? await readMrz(fileId, bytes) : null;
      return json({ ok: false, readError: r.error, code: r.code, fileId, prefill });
    }
    const read = manual ? mrzFor(fileId) : null;
    if (read && (["fullName", "idNumber", "dob", "expiry"] as const).every((k) => !read[k] || read[k] === r[k])) { r.readFrom = "mrz"; r.sex = read.sex; }
    co.idData = r;
    audit(appId, `Co-owner ${co.name}`, "Scanned ID", r.readFrom ? "Read from the machine-readable lines" : manual ? "Details typed by hand" : "Read automatically");
  } else if (kind === "selfie") {
    const frames = form.getAll("frame").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
    const extra = [];
    for (const f of frames) extra.push(storeFile(appId, "coowner_selfie_frame", f.type || "image/jpeg", Buffer.from(await f.arrayBuffer())).id);
    const method = form.get("method") === "active" ? "active" : "passive";
    const liveness = evaluateLiveness({ method, motion: Number(form.get("motion") ?? 0), frames: extra.length + 1, forceFail: app.data.demo?.forceLivenessFail });
    const score = faceMatchScore(sha, fileSha(co.idData?.fileId), app.data.demo?.forceFaceMismatch);
    co.selfie = { fileId, extraFileIds: extra, liveness, faceMatch: { score, passed: score >= FACE_MATCH_THRESHOLD } };
    audit(appId, `Co-owner ${co.name}`, "Took selfie", liveness.method === "active" ? "Live check with prompts" : "Uploaded photo");
  } else return bad("Unknown upload.");
  saveCoOwner(co);
  return json({ ok: true });
}
