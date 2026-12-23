"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Spinner } from "./ui";
import { DEMO } from "@/lib/brand";

export type Sample = { label: string; file: string; note?: string };

/** Shrink big phone photos before upload. Small files (like the bundled samples) are sent untouched. */
export async function prepareImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 1.5 * 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.85));
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export async function sampleFile(path: string) {
  const res = await fetch(`/samples/${path}`);
  const blob = await res.blob();
  return new File([blob], path.split("/").pop()!, { type: blob.type || "image/png" });
}

export function useDemoMode() {
  const [on, setOn] = useState(DEMO);
  useEffect(() => {
    if (!DEMO) return;
    setOn(localStorage.getItem("ekyb_demo") !== "0");
    const h = () => setOn(localStorage.getItem("ekyb_demo") !== "0");
    window.addEventListener("ekyb-demo", h);
    return () => window.removeEventListener("ekyb-demo", h);
  }, []);
  const set = (v: boolean) => {
    localStorage.setItem("ekyb_demo", v ? "1" : "0");
    window.dispatchEvent(new Event("ekyb-demo"));
  };
  return [on, set] as const;
}

function cameraSupported() {
  return typeof window !== "undefined" && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
}

export function SamplePicker({ samples, onPick }: { samples: Sample[]; onPick: (f: File) => void }) {
  const demo = false;
  const [busy, setBusy] = useState<string | null>(null);
  if (!demo || !samples.length) return null;
  return (
    <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-800">
        <span className="rounded bg-amber-200 px-1.5 py-0.5">Demo</span> Use a sample instead
      </div>
      <div className="flex flex-wrap gap-2">
        {samples.map((s) => (
          <button
            key={s.file}
            type="button"
            disabled={!!busy}
            onClick={async () => {
              setBusy(s.file);
              onPick(await sampleFile(s.file));
              setBusy(null);
            }}
            className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-700 ring-1 ring-amber-200 hover:bg-amber-100"
            title={s.note}
          >
            {busy === s.file && <Spinner className="h-3 w-3" />}
            {s.label}
            {s.note && <span className="text-[10px] font-normal text-amber-700">· {s.note}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Camera with a framing guide. Falls back to the phone's own camera/file picker when live camera
 * isn't available (e.g. the page isn't on HTTPS).
 */
export function CameraCapture({ facing, overlay, onFile, samples = [], busy }: { facing: "user" | "environment"; overlay: "card" | "document" | "scene"; onFile: (f: File) => void; samples?: Sample[]; busy?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "starting" | "live" | "unavailable">("idle");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!cameraSupported()) return setState("unavailable");
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (!videoRef.current) return s.getTracks().forEach((t) => t.stop()); // left this screen meanwhile
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => {});
      }
      setState("live");
    } catch {
      setState("unavailable");
    }
  }, [facing]);

  useEffect(() => stop, [stop]);

  const shoot = async () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const ctx = c.getContext("2d")!;
    if (facing === "user") { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
    stop();
    setState("idle");
    onFile(new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" }));
  };

  const frame =
    overlay === "card" ? "aspect-[1.586] w-[86%]" : overlay === "document" ? "aspect-[0.72] h-[86%]" : "inset-4";

  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept="image/*" capture={facing} className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(await prepareImage(f)); }} />
      {/* No "capture" here, so phones offer the photo gallery instead of opening the camera */}
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(await prepareImage(f)); }} />
      <div className={`relative overflow-hidden rounded-3xl bg-slate-900 ${overlay === "document" ? "aspect-[3/4]" : "aspect-[4/3]"}`}>
        <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${state === "live" ? "" : "hidden"} ${facing === "user" ? "-scale-x-100" : ""}`} />
        {state === "live" ? (
          <>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className={`${overlay === "scene" ? "absolute" : "relative"} ${frame} rounded-2xl border-[3px] border-white/90 shadow-[0_0_0_9999px_rgba(15,23,42,.45)]`}>
                {overlay !== "scene" && <div className="scanline absolute left-2 right-2 h-0.5 bg-emerald-400/80 shadow-[0_0_12px_2px_rgba(52,211,153,.7)]" />}
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-4 flex justify-center">
              <button type="button" onClick={shoot} aria-label="Take photo" className="h-16 w-16 rounded-full border-4 border-white bg-white/30 backdrop-blur transition active:scale-90" />
            </div>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => (cameraSupported() && state !== "unavailable" ? start() : fileRef.current?.click())} className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
            {busy || state === "starting" ? <Spinner className="h-8 w-8" /> : (
              <>
                <span className="grid h-16 w-16 place-items-center rounded-full bg-white/15">
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
                </span>
                <span className="text-base font-semibold">{busy ? "Reading…" : "Open camera"}</span>
                {state === "unavailable" && <span className="px-6 text-center text-xs text-white/70">Live camera isn&apos;t available here, so we&apos;ll use your phone&apos;s camera app.</span>}
              </>
            )}
          </button>
        )}
      </div>
      <div className="flex justify-center">
        <button type="button" onClick={() => { stop(); setState("idle"); galleryRef.current?.click(); }} className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline">
          Upload a photo instead
        </button>
      </div>
      <SamplePicker samples={samples} onPick={onFile} />
    </div>
  );
}

/* ---------------- Face check (MediaPipe, runs on the phone) ----------------
 * Files are served by this app from /public/face, so it works offline and no
 * photo leaves the phone for this step. Nothing passes unless a real face does
 * what the prompts ask: one face, fully in the oval, turning left and right, then smiling.
 */
type Landmarker = import("@mediapipe/tasks-vision").FaceLandmarker;
type FaceResult = import("@mediapipe/tasks-vision").FaceLandmarkerResult;
const loaders: Partial<Record<"VIDEO" | "IMAGE", Promise<Landmarker>>> = {};
/** The face library prints a harmless start-up note ("INFO: Created TensorFlow Lite...") as an error. Log it as info. */
let quiet = false;
function quietFaceInfo() {
  if (quiet) return;
  quiet = true;
  const error = console.error;
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].startsWith("INFO: ")) console.info(...args);
    else error.apply(console, args);
  };
}

function loadFace(mode: "VIDEO" | "IMAGE") {
  quietFaceInfo(); // before the library loads
  const p = (loaders[mode] ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/face/wasm");
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/face/face_landmarker.task", delegate: "CPU" },
      runningMode: mode, numFaces: 2, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    });
  })());
  p.catch((e) => { console.error("Face check couldn't start", e); delete loaders[mode]; });
  return p;
}

type FaceState = { ok: boolean; hint?: string; count: number; turn: number; smile: number };
/** Is there exactly one whole face, inside the oval and close enough? `vis` = part of the frame shown on screen. */
function assessFace(res: FaceResult, vis = { x0: 0, x1: 1, y0: 0, y1: 1 }, oval = true): FaceState {
  const count = res.faceLandmarks.length;
  const none = { count, turn: 0, smile: 0 };
  if (count === 0) return { ...none, ok: false, hint: oval ? "Move your face into the oval" : "We couldn't see a face in this photo" };
  if (count > 1) return { ...none, ok: false, hint: "Only you in the picture, please" };
  const l = res.faceLandmarks[0];
  const xs = l.map((p) => (p.x - vis.x0) / (vis.x1 - vis.x0));
  const ys = l.map((p) => (p.y - vis.y0) / (vis.y1 - vis.y0));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  // Head turn in degrees, from the 3D head pose. A flat photo tilted in front of the camera
  // barely changes this (a few degrees); a real head turning does (20°+).
  const m = res.facialTransformationMatrixes?.[0]?.data;
  const turn = m ? (Math.atan2(-m[2], Math.hypot(m[0], m[1])) * 180) / Math.PI : 0;
  const bs = res.faceBlendshapes?.[0]?.categories ?? [];
  const smile = ((bs.find((c) => c.categoryName === "mouthSmileLeft")?.score ?? 0) + (bs.find((c) => c.categoryName === "mouthSmileRight")?.score ?? 0)) / 2;
  const base = { count, turn, smile };
  if (x0 < 0 || x1 > 1 || y0 < 0 || y1 > 1) return { ...base, ok: false, hint: oval ? "Move back a little so your whole face fits" : "Part of the face is cut off in this photo" };
  if (x1 - x0 < (oval ? 0.35 : 0.15)) return { ...base, ok: false, hint: oval ? "Come a little closer" : "The face is too small in this photo" };
  if (oval && (x0 < 0.08 || x1 > 0.92 || y0 < 0.06 || y1 > 0.94)) return { ...base, ok: false, hint: "Move your face into the oval" };
  return { ...base, ok: true };
}

/** Photo upload / camera app / demo sample: the photo must show exactly one whole face. */
async function checkSelfiePhoto(f: File): Promise<string | null> {
  try {
    const fl = await loadFace("IMAGE");
    const bmp = await createImageBitmap(f);
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    c.getContext("2d")!.drawImage(bmp, 0, 0); bmp.close();
    const s = assessFace(fl.detect(c), undefined, false);
    return s.ok ? null : `${s.hint}. Take a clear selfie with your whole face showing.`;
  } catch {
    return "We couldn't start the face check. Reload the page and try again.";
  }
}

const PROMPTS = ["Look straight at the camera", "Turn your head slightly left", "Now slightly right", "Now smile!"];

/** Active liveness with real face tracking. Progress only moves while one real face follows the prompts. */
export function LivenessCapture({ onDone, busy, samples = [] }: { onDone: (r: { main: File; frames: File[]; motion: number; method: "active" | "passive" }) => void; busy?: boolean; samples?: Sample[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const runId = useRef(0);
  const [phase, setPhase] = useState<"idle" | "starting" | "running" | "unavailable" | "error">("idle");
  const [prompt, setPrompt] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [faceOk, setFaceOk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!cameraSupported()) setPhase("unavailable");
    loadFace(cameraSupported() ? "VIDEO" : "IMAGE").catch(() => {}); // get it ready early
  }, []);
  const stop = () => { runId.current++; streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  useEffect(() => () => stop(), []);

  const grab = (w: number) => {
    const v = videoRef.current!;
    const c = document.createElement("canvas");
    const s = w / v.videoWidth;
    c.width = w; c.height = Math.round(v.videoHeight * s);
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.translate(c.width, 0); ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0, c.width, c.height);
    return c;
  };
  const toFile = (c: HTMLCanvasElement, name: string) => new Promise<File>((r) => c.toBlob((b) => r(new File([b!], name, { type: "image/jpeg" })), "image/jpeg", 0.88));
  const gray = (c: HTMLCanvasElement) => {
    const t = document.createElement("canvas"); t.width = 32; t.height = 32;
    const x = t.getContext("2d", { willReadFrequently: true })!; x.drawImage(c, 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data; const g = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) g[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255;
    return g;
  };

  const run = async () => {
    if (!cameraSupported()) { setPhase("unavailable"); return; }
    setPhase("starting"); setMsg(null); setHint(null); setPrompt(0);
    let fl: Landmarker;
    try { fl = await loadFace("VIDEO"); } catch { setPhase("error"); setMsg("We couldn't start the face check. Reload the page and try again."); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: false });
      if (!videoRef.current) return s.getTracks().forEach((t) => t.stop()); // left this screen meanwhile
      streamRef.current = s;
      videoRef.current!.srcObject = s;
      await videoRef.current!.play().catch(() => {});
    } catch { setPhase("unavailable"); return; }
    setPhase("running");
    const id = ++runId.current;
    const v = videoRef.current!;
    const shots: HTMLCanvasElement[] = [];
    let step = 0, heldSince = 0, firstSide = 0, lostSince = 0, lastTs = 0;
    const started = performance.now();

    const finish = async () => {
      stop(); setPhase("idle");
      const g = shots.map(gray);
      let motion = 0;
      for (let i = 1; i < g.length; i++) { let sum = 0; for (let j = 0; j < 1024; j++) sum += Math.abs(g[i][j] - g[i - 1][j]); motion += sum / 1024; }
      motion /= g.length - 1;
      const main = await toFile(shots[0], "selfie.jpg");
      const frames = await Promise.all(shots.slice(1).map((c, i) => toFile(c, `frame-${i + 1}.jpg`)));
      onDone({ main, frames, motion: Math.round(motion * 1000) / 1000, method: "active" });
    };

    const tick = () => {
      if (id !== runId.current) return; // stopped
      const now = performance.now();
      if (now - started > 60000) { stop(); setPhase("error"); setMsg("That took too long. Let's try again: keep your whole face in the oval and follow the prompts."); return; }
      if (v.readyState >= 2 && v.videoWidth && now - lastTs > 60) {
        lastTs = now;
        // Which part of the camera frame is visible in the 3:4 box on screen
        const fa = v.videoWidth / v.videoHeight, box = 3 / 4;
        const vis = fa > box ? { x0: 0.5 - box / fa / 2, x1: 0.5 + box / fa / 2, y0: 0, y1: 1 } : { x0: 0, x1: 1, y0: 0.5 - fa / box / 2, y1: 0.5 + fa / box / 2 };
        const f = assessFace(fl.detectForVideo(v, now), vis);
        setFaceOk(f.ok); setHint(f.ok ? null : f.hint ?? null);
        if (!f.ok) {
          heldSince = 0;
          // Face gone (or a second face) for over a second mid-check: start again, so nobody can swap in
          if (f.count !== 1) { lostSince ||= now; if (step > 0 && now - lostSince > 1000) { step = 0; shots.length = 0; firstSide = 0; setPrompt(0); setHint("We lost your face. Let's start again."); } }
        } else {
          lostSince = 0;
          // Start neutral and end smiling: a printed photo or a screen can't change its expression
          const met = step === 0 ? Math.abs(f.turn) < 10 && f.smile < 0.35
            : step === 1 ? Math.abs(f.turn) > 15
            : step === 2 ? f.turn * firstSide < -15
            : f.smile > 0.5;
          if (!met) heldSince = 0;
          else {
            heldSince ||= now;
            if (now - heldSince > (step === 0 ? 600 : 250)) {
              if (step === 1) firstSide = Math.sign(f.turn);
              shots.push(grab(720)); heldSince = 0; step++;
              if (step === PROMPTS.length) { finish(); return; }
              setPrompt(step);
            }
          }
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const passive = async (f: File) => {
    setChecking(true); setMsg(null);
    const problem = await checkSelfiePhoto(f);
    setChecking(false);
    if (problem) { setMsg(problem); return; }
    onDone({ main: f, frames: [], motion: 0, method: "passive" });
  };

  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept="image/*" capture="user" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) passive(await prepareImage(f)); }} />
      <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-[2rem] bg-slate-900">
        <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${phase === "running" ? "" : "hidden"}`} />
        {phase === "running" ? (
          <>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className={`h-[72%] w-[70%] rounded-[50%] border-[3px] shadow-[0_0_0_9999px_rgba(15,23,42,.55)] transition-colors ${faceOk ? "border-emerald-400" : "border-amber-300"}`} />
            </div>
            <div className={`absolute inset-x-3 top-3 rounded-2xl px-4 py-3 text-center text-sm font-semibold animate-pop ${hint ? "bg-amber-100 text-amber-900" : "bg-white/95 text-slate-900"}`} key={hint ?? prompt}>
              {hint ?? PROMPTS[prompt]}
            </div>
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
              {PROMPTS.map((_, i) => <span key={i} className={`h-1.5 w-8 rounded-full ${i < prompt ? "bg-emerald-400" : i === prompt ? "bg-white" : "bg-white/40"}`} />)}
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
            {busy || checking || phase === "starting" ? (
              <><Spinner className="h-8 w-8" /><p className="text-sm text-white/80">{phase === "starting" ? "Getting the face check ready…" : "Checking your selfie…"}</p></>
            ) : (
              <>
                <div className="h-40 w-32 rounded-[50%] border-[3px] border-dashed border-white/50" />
                <p className="text-sm text-white/80">{phase === "unavailable" ? "Live camera isn't available here. Take a selfie with your camera app instead." : "Good light, no hat, mask or sunglasses. Keep your whole face in the oval and follow the prompts."}</p>
              </>
            )}
          </div>
        )}
      </div>
      {msg && <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{msg}</p>}
      {phase === "running" && (
        <div className="text-center"><button type="button" onClick={() => { stop(); setPhase("idle"); }} className="text-sm font-medium text-slate-500">Cancel</button></div>
      )}
      {phase !== "running" && (
        <div className="space-y-2">
          {phase !== "unavailable" ? (
            <Button className="w-full" onClick={run} loading={busy || checking || phase === "starting"}>{phase === "error" || msg ? "Try again" : "Start selfie check"}</Button>
          ) : (
            <Button className="w-full" onClick={() => fileRef.current?.click()} loading={busy || checking}>Take a selfie</Button>
          )}
          {phase !== "unavailable" && (
            <div className="text-center">
              <button type="button" onClick={() => fileRef.current?.click()} className="text-sm font-medium text-brand-700">Camera not working? Upload a selfie</button>
            </div>
          )}
          <SamplePicker samples={samples} onPick={passive} />
        </div>
      )}
    </div>
  );
}
