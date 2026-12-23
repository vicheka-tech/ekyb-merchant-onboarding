/**
 * Pretend face match + liveness. Real build: a vendor SDK (e.g. active liveness + 1:1 face match).
 * The browser runs a simple active check (the person follows prompts while we capture frames and
 * measure movement between them). Face match is simulated with a stable score.
 */
import crypto from "node:crypto";

export function faceMatchScore(selfieSha: string, idSha: string, forceMismatch?: boolean) {
  if (forceMismatch) return 0.41;
  const h = crypto.createHash("sha1").update(selfieSha + idSha).digest();
  return Math.round((0.86 + (h[0] / 255) * 0.11) * 100) / 100; // 0.86 – 0.97
}

export const FACE_MATCH_THRESHOLD = 0.8;
export const LIVENESS_MOTION_THRESHOLD = 0.02;

export function evaluateLiveness(opts: { method: "active" | "passive"; motion?: number; frames?: number; forceFail?: boolean }) {
  if (opts.forceFail) {
    return { passed: false, method: opts.method, score: 0.12, detail: "No natural movement between frames. Could be a printed photo or a screen." };
  }
  if (opts.method === "passive") {
    return { passed: true, method: "passive" as const, score: 0.7, detail: "Photo was uploaded, so we couldn't run the live check." };
  }
  const motion = opts.motion ?? 0;
  const passed = (opts.frames ?? 0) >= 3 && motion >= LIVENESS_MOTION_THRESHOLD;
  return {
    passed,
    method: "active" as const,
    score: Math.min(0.99, Math.round((0.6 + motion * 4) * 100) / 100),
    detail: passed
      ? "Person followed the on-screen prompts and moved naturally."
      : "Too little movement while following the prompts. Could be a photo held up to the camera.",
  };
}
