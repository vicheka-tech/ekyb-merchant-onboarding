"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, ErrorNote, Logo, Spinner, api, inputCls } from "../ui";
import { SmsToast } from "../sms-toast";
import { KhqrCard } from "../khqr-card";
import { useDemoMode, CameraCapture } from "../capture";
import { DEMO } from "@/lib/brand";
import { CountryPicker } from "../country-picker";
import { COUNTRIES, countryFromDial, type Country } from "@/lib/countries";
import { type View, STEP_TITLES, StepHeader, titleCase, LOCATION_PRESETS } from "./shared";
import {
  BusinessTypeStep, DocumentsStep, ConfirmDocumentsStep, BusinessInfoStep, IdScanStep, SelfieStep,
  CoOwnersStep, ShopPhotoStep, ReviewStep, step,
} from "./steps";

const TAB_KEY = "ekyb_tab_seen";

export default function MerchantApp() {
  const [view, setView] = useState<View | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [pendingPhone, setPendingPhone] = useState<string>();

  const load = useCallback(async () => {
    const r = await api<{ signedIn: boolean; app?: View }>("/api/me");
    if (r.error) return setSignedIn((s) => s ?? false); // connection blip: keep the current screen
    setSignedIn(r.signedIn);
    setView(r.app ?? null);
  }, []);
  // A new tab, or the app opened again after closing it, starts at the welcome screen.
  // Refreshing, or going to the camera and back, keeps your place (same tab).
  // Progress is still saved: sign in again with the same number to carry on.
  useEffect(() => {
    (async () => {
      const last = Number(sessionStorage.getItem(TAB_KEY) ?? 0);
      if (!last || Date.now() - last > 30 * 60 * 1000) await api("/api/auth/logout", {});
      sessionStorage.setItem(TAB_KEY, String(Date.now()));
      load();
    })();
    const seen = () => sessionStorage.setItem(TAB_KEY, String(Date.now()));
    window.addEventListener("pagehide", seen);
    document.addEventListener("visibilitychange", seen);
    return () => { window.removeEventListener("pagehide", seen); document.removeEventListener("visibilitychange", seen); };
  }, [load]);

  // Keep result screens fresh (e.g. a co-owner finishing, or ops approving)
  useEffect(() => {
    if (!view || !["awaiting_coowners", "pending_review", "info_requested"].includes(view.status)) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [view, load]);

  const phone = view?.phone ?? pendingPhone;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[#f5f7fb]">
      <SmsToast phone={DEMO ? phone : undefined} onCode={(c) => window.dispatchEvent(new CustomEvent("ekyb-otp", { detail: c }))} />
      {signedIn === null ? (
        <div className="grid flex-1 place-items-center"><Spinner className="h-8 w-8 text-brand-700" /></div>
      ) : !signedIn || !view ? (
        <SignIn onPhone={setPendingPhone} onDone={load} />
      ) : (
        <Flow view={view} setView={setView} reload={load} />
      )}
     
    </div>
  );
}

/* ---------------- Sign in ---------------- */
function SignIn({ onDone, onPhone }: { onDone: () => void; onPhone: (p: string) => void }) {
  const [stage, setStage] = useState<"welcome" | "phone" | "code">("welcome");
  const [phone, setPhone] = useState("");
  const [norm, setNorm] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [retry, setRetry] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (retry <= 0) return;
    const t = setTimeout(() => setRetry(retry - 1), 1000);
    return () => clearTimeout(t);
  }, [retry]);

  const verify = useCallback(async (c: string) => {
    setBusy(true); setErr(undefined);
    const r = await api<{ ok: boolean }>("/api/auth/otp/verify", { phone: norm, code: c });
    setBusy(false);
    if (r.ok) onDone(); else { setErr(r.error); setCode(""); codeRef.current?.focus(); }
  }, [norm, onDone]);

  useEffect(() => {
    const h = (e: Event) => { const c = (e as CustomEvent).detail as string; setCode(c); };
    window.addEventListener("ekyb-otp", h);
    return () => window.removeEventListener("ekyb-otp", h);
  }, [verify]);

  const [country, setCountry] = useState<Country>(COUNTRIES[0]);
  // Typing a code like "+66" into the number box switches the country (and flag) to match
  const onPhoneChange = (v: string) => {
    if (v.trim().startsWith("+")) {
      const c = countryFromDial(v);
      if (c) {
        setCountry(c);
        setPhone(v.trim().slice(1 + c.dial.length).trimStart());
        return;
      }
    }
    setPhone(v);
  };
  const send = async () => {
    setBusy(true); setErr(undefined);
    const full = `+${country.dial}${phone.replace(/\D/g, "").replace(/^0/, "")}`;
    const r = await api<{ ok: boolean; phone: string; retryIn: number }>("/api/auth/otp/request", { phone: full });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setNorm(r.phone); onPhone(r.phone); setRetry(r.retryIn); setStage("code");
    setTimeout(() => codeRef.current?.focus(), 50);
  };

  if (stage === "welcome") {
    return (
      <div className="flex flex-1 flex-col">
        <div className="relative overflow-hidden bg-brand-800 px-6 pb-14 pt-6 text-white">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-600/40" />
          <div className="absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-brand-900/60" />
          <div className="relative"><Logo light /></div>
          <h1 className="relative mt-12 text-[32px] font-bold leading-tight tracking-tight">Accept KHQR payments at your shop</h1>
          <p className="relative mt-3 text-[16px] text-white/80">Open a merchant account on your phone in about 5 minutes. No branch visit, no paperwork.</p>
        </div>
        <div className="-mt-6 flex-1 rounded-t-3xl bg-[#f5f7fb] px-6 pt-7">
          <ul className="space-y-4">
            {[
              ["Have your ID card or passport ready", "M3 6h18v12H3zM7 10h4M7 14h6M15 10h2v4h-2z"],
              ["Shops and companies: your patent or MOC certificate", "M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6"],
              ["Stand at your shop for one photo at the end", "M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z"],
            ].map(([t, d]) => (
              <li key={t} className="flex items-center gap-3 text-[15px] text-slate-700">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-slate-200">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d={d} /></svg>
                </span>
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-8 space-y-3 pb-8">
            <Button className="w-full" onClick={() => setStage("phone")}>Get started</Button>
            <p className="text-center text-sm text-slate-500">Started already? Tap Get started and use the same number to pick up where you left off.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col px-6 pt-5">
      <button onClick={() => (stage === "code" ? setStage("phone") : setStage("welcome"))} className="mb-6 -ml-2 h-10 w-10 rounded-full text-2xl text-slate-600 hover:bg-slate-200" aria-label="Back">‹</button>
      {stage === "phone" ? (
        <>
          <StepHeader title="What's your phone number?" sub="We'll text you a 6-digit code to confirm it's you." />
          <div className="flex gap-2">
            <CountryPicker value={country} onChange={setCountry} />
            <input autoFocus className={`${inputCls} min-w-0`} inputMode="tel" autoComplete="tel-national" placeholder={country.iso === "KH" ? "012 345 678" : "Phone number"} value={phone} onChange={(e) => onPhoneChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          </div>
          <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
          <div className="mt-auto pb-8 pt-6"><Button className="w-full" loading={busy} disabled={phone.replace(/\D/g, "").length < 6} onClick={send}>Send code</Button></div>
        </>
      ) : (
        <>
          <StepHeader title="Enter the code" sub={`We sent it by SMS to ${norm.replace("+855", "0").replace(/^(\d{3})(\d{3})/, "$1 $2 ")}.`} />
          <input
            ref={codeRef}
            className={`${inputCls} text-center font-mono text-2xl tracking-[0.5em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); }}
          />
          <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
          <div className="mt-4 text-center text-sm">
            {retry > 0 ? <span className="text-slate-500">Send a new code in {retry}s</span> : <button className="font-semibold text-brand-700" onClick={send}>Send a new code</button>}
          </div>
          <div className="mt-auto pb-8 pt-6"><Button className="w-full" loading={busy} disabled={code.length !== 6} onClick={() => verify(code)}>Continue</Button></div>
        </>
      )}
    </div>
  );
}

/* ---------------- Flow ---------------- */
function Flow({ view, setView, reload }: { view: View; setView: (v: View) => void; reload: () => void }) {
  const [exiting, setExiting] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [view.step, view.status]);

  const [cameBack, setCameBack] = useState(false);
  const goto = async (s: string, back = false) => {
    setCameBack(back);
    const r = await step("goto", { step: s });
    if (r.app) setView(r.app);
  };
  const resume = async () => {
    const r = await step("resume");
    if (r.app) setView(r.app);
  };
  const exit = async () => {
    setExiting(true);
    await api("/api/auth/logout", {});
    window.location.reload();
  };

  if (view.status !== "draft") return <Outcome view={view} setView={setView} reload={reload} onExit={exit} />;

  const steps = view.steps.filter((s) => s !== "review");
  const idx = view.step === "review" ? steps.length : steps.indexOf(view.step);
  const prev = view.steps[view.steps.indexOf(view.step) - 1];
  // Went back to a photo step that's already done? Let them keep it and move on.
  const alreadyDone: Record<string, string | undefined> = {
    id_scan: view.idDoc ? `${titleCase(view.idDoc.fullName)} · ${view.idDoc.idNumber}` : undefined,
    selfie: view.selfie ? "Your selfie is saved" : undefined,
    shop_photo: view.shop ? "Your shop photo is saved" : undefined,
  };
  const kept = alreadyDone[view.step];

  return (
    <div ref={top} className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 bg-[#f5f7fb]/95 px-5 pb-3 pt-3 backdrop-blur">
        <div className="flex h-10 items-center justify-between">
          {prev ? <button onClick={() => goto(prev, true)} className="-ml-2 h-10 w-10 rounded-full text-2xl text-slate-600 hover:bg-slate-200" aria-label="Back">‹</button> : <Logo small />}
          <span className="text-xs font-medium text-slate-500">{view.step === "review" ? "Last step" : !view.businessType ? "Getting started" : `Step ${idx + 1} of ${steps.length} · ${STEP_TITLES[view.step]}`}</span>
          <button onClick={exit} disabled={exiting} className="text-sm font-semibold text-brand-700">Save &amp; exit</button>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-brand-600 transition-all duration-500" style={{ width: `${Math.round(((idx + (view.step === "review" ? 0.5 : 0)) / steps.length) * 100) || 4}%` }} />
        </div>
      </header>
      <main className="flex-1 px-5 pb-6 pt-3">
        {kept && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
            <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-600 text-sm font-bold text-white">✓</span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold text-emerald-900">Already done</div>
              <div className="truncate text-emerald-800">{kept}</div>
            </div>
            <Button className="min-h-10 px-4 text-sm" onClick={resume}>Continue ›</Button>
          </div>
        )}
        {view.step === "business_type" && <BusinessTypeStep view={view} setView={setView} />}
        {view.step === "documents" && <DocumentsStep view={view} setView={setView} />}
        {view.step === "confirm_documents" && <ConfirmDocumentsStep view={view} setView={setView} onBack={() => goto("documents")} />}
        {view.step === "business_info" && <BusinessInfoStep view={view} setView={setView} startAtEnd={cameBack} />}
        {view.step === "id_scan" && <IdScanStep setView={setView} />}
        {view.step === "selfie" && <SelfieStep view={view} setView={setView} />}
        {view.step === "co_owners" && <CoOwnersStep view={view} setView={setView} />}
        {view.step === "shop_photo" && <ShopPhotoStep setView={setView} />}
        {view.step === "review" && <ReviewStep view={view} setView={setView} goto={goto} />}
      </main>
    </div>
  );
}

/* ---------------- Outcomes ---------------- */
function Outcome({ view, setView, reload, onExit }: { view: View; setView: (v: View) => void; reload: () => void; onExit: () => void }) {
  const name = view.business?.shopName ?? titleCase(view.documents[0]?.businessName);
  const shell = (children: React.ReactNode) => (
    <div className="flex flex-1 flex-col px-6 pb-8 pt-5">
      <div className="flex items-center justify-between"><Logo small /><button onClick={onExit} className="text-sm font-semibold text-brand-700">Sign out</button></div>
      {children}
    </div>
  );

  if (view.status === "auto_approved" || view.status === "approved") {
    return shell(
      <div className="mt-6 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-3xl text-emerald-600 animate-pop">✓</div>
        <h1 className="mt-4 text-[26px] font-bold tracking-tight">You&apos;re ready to take payments</h1>
        <p className="mt-2 text-slate-600">Customers can scan this code with any Bakong or banking app.</p>
        <div className="mt-6"><KhqrCard payload={view.khqr!} name={name ?? "Merchant"} merchantId={view.merchantId} /></div>
        <div className="mt-6 rounded-2xl bg-white p-4 text-left text-sm text-slate-600 ring-1 ring-slate-200">
          <div className="font-semibold text-slate-900">What happens next</div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Payments land in your merchant account straight away.</li>
            <li>We&apos;ll text you a link to set up the merchant app.</li>
            <li>A printed KHQR stand will be delivered to your shop.</li>
          </ul>
        </div>
      </div>
    );
  }

  if (view.status === "awaiting_coowners") {
    return shell(
      <div className="mt-6">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-3xl animate-pop">⏳</div>
        <h1 className="mt-4 text-center text-[26px] font-bold tracking-tight">Almost there</h1>
        <p className="mt-2 text-center text-slate-600">We&apos;re waiting for your co-owners to confirm it&apos;s them. As soon as they do, we&apos;ll finish your application and text you.</p>
        <div className="mt-6"><CoOwnersStep view={view} setView={setView} submitted /></div>
        <p className="mt-4 text-center text-xs text-slate-400">Reference {view.ref}</p>
      </div>
    );
  }

  if (view.status === "info_requested") return shell(<InfoRequested view={view} setView={setView} reload={reload} />);

  if (view.status === "rejected") {
    return shell(
      <div className="mt-10 text-center">
        <h1 className="text-[24px] font-bold tracking-tight">Thank you for applying</h1>
        <p className="mt-2 text-slate-600">We&apos;re not able to open a merchant account for you at the moment. If you have questions, call us on 023 999 999 and quote reference {view.ref}.</p>
      </div>
    );
  }

  // pending_review: never tell the merchant why
  return shell(
    <div className="mt-10 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-3xl text-emerald-600 animate-pop">✓</div>
      <h1 className="mt-4 text-[26px] font-bold tracking-tight">Application submitted</h1>
      <p className="mt-2 text-slate-600">Thanks! Our team is finishing a few checks. We&apos;ll text you, usually within one working day.</p>
      <div className="mx-auto mt-6 max-w-xs rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200">
        <div className="text-slate-500">Your reference</div>
        <div className="mt-1 font-mono text-lg font-semibold tracking-wide">{view.ref}</div>
      </div>
      <p className="mt-6 text-sm text-slate-500">You can close this page. Open the same link any time to check.</p>
    </div>
  );
}

function InfoRequested({ view, setView, reload }: { view: View; setView: (v: View) => void; reload: () => void }) {
  const req = view.infoRequest!;
  const [active, setActive] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>(req.done);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const label: Record<string, string> = { documents: "Business documents", extra_document: "Extra document", id_scan: "ID scan", selfie: "Selfie", shop_photo: "Shop photo", business_info: "Business details" };
  const finish = (item: string) => { setDone((d) => [...new Set([...d, item])]); setActive(null); };

  if (active) {
    return (
      <div className="mt-4">
        <button onClick={() => setActive(null)} className="mb-3 text-sm font-semibold text-brand-700">‹ Back</button>
        {active === "documents" && (
          <DocsRedo view={view} setView={setView} onDone={() => finish("documents")} />
        )}
        {active === "extra_document" && <ExtraDoc note={req.note} setView={setView} onDone={() => finish("extra_document")} />}
        {active === "id_scan" && <IdScanStep setView={setView} onDone={() => finish("id_scan")} />}
        {active === "selfie" && <SelfieStep view={view} setView={setView} onDone={() => finish("selfie")} />}
        {active === "shop_photo" && <ShopPhotoStep setView={(v) => { setView(v); finish("shop_photo"); }} />}
        {active === "business_info" && <BusinessInfoStep view={view} submitLabel="Save" setView={(v) => { setView(v); finish("business_info"); }} />}
      </div>
    );
  }
  return (
    <div className="mt-6">
      <h1 className="text-[26px] font-bold tracking-tight">We need one more thing</h1>
      <p className="mt-2 text-slate-600">To finish your application, please send us the following again.</p>
      {req.note && <div className="mt-4 rounded-2xl bg-brand-50 p-4 text-[15px] text-brand-900">“{req.note}”</div>}
      <div className="mt-4 space-y-2">
        {req.items.map((i) => (
          <button key={i} onClick={() => setActive(i)} className="flex w-full items-center justify-between rounded-2xl bg-white px-4 py-4 text-left font-semibold ring-1 ring-slate-200">
            {label[i]}
            {done.includes(i) ? <span className="text-sm text-emerald-600">✓ Done</span> : <span className="text-slate-400">›</span>}
          </button>
        ))}
      </div>
      <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
      <Button className="mt-6 w-full" disabled={!req.items.every((i) => done.includes(i))} loading={busy} onClick={async () => {
        setBusy(true);
        const r = await step("send_info");
        setBusy(false);
        if (r.app) { setView(r.app); reload(); } else setErr(r.error);
      }}>Send to the bank</Button>
    </div>
  );
}

function ExtraDoc({ note, setView, onDone }: { note: string; setView: (v: View) => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  return (
    <div>
      <StepHeader title="Upload the document" sub={note || "Take a photo of the document the bank asked for."} />
      <CameraCapture facing="environment" overlay="document" busy={busy} onFile={async (f) => {
        setBusy(true); setErr(undefined);
        const fd = new FormData(); fd.set("kind", "extra"); fd.set("file", f);
        const r = await api<{ app?: View }>("/api/me/upload", fd);
        setBusy(false);
        if (r.app) { setView(r.app); onDone(); } else setErr(r.error);
      }} />
      <div className="mt-3"><ErrorNote>{err}</ErrorNote></div>
    </div>
  );
}

function DocsRedo({ view, setView, onDone }: { view: View; setView: (v: View) => void; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (confirming) return <ConfirmDocumentsStep view={view} setView={(v) => { setView(v); onDone(); }} onBack={() => setConfirming(false)} />;
  return <DocumentsStep view={view} setView={setView} onContinue={() => setConfirming(true)} />;
}

/* ---------------- Demo panel ---------------- */
function DemoPanel({ view, setView }: { view: View | null; setView: (v: View) => void }) {
  const [open, setOpen] = useState(false);
  const [demo, setDemo] = useDemoMode();
  const [loc, setLoc] = useState("real");
  useEffect(() => { setLoc(localStorage.getItem("ekyb_loc") ?? "real"); }, [open]);
  const flags = view?.demo ?? {};
  const setFlag = async (k: string, v: boolean) => {
    const r = await api<{ app?: View }>("/api/me/demo", { ...flags, [k]: v });
    if (r.app) setView(r.app);
  };
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Demo controls" className="fixed right-0 top-[42%] z-40 rounded-l-lg bg-amber-400/90 px-0.5 py-2.5 text-[9px] font-bold tracking-widest text-amber-950 shadow [writing-mode:vertical-rl]">DEMO</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <h2 className="text-lg font-bold">Demo controls</h2>
            <p className="text-sm text-slate-500">For presenting the prototype. Real merchants never see this.</p>
            <div className="mt-4 space-y-3 text-sm">
              <Toggle label="Show sample documents on upload screens" on={demo} set={setDemo} />
              {view && <Toggle label="Make the next selfie fail the live check" on={!!flags.forceLivenessFail} set={(v) => setFlag("forceLivenessFail", v)} />}
              {view && <Toggle label="Make the face not match the ID" on={!!flags.forceFaceMismatch} set={(v) => setFlag("forceFaceMismatch", v)} />}
              <label className="block">
                <span className="mb-1 block font-medium">Shop photo location</span>
                <select className={`${inputCls} py-2 text-sm`} value={loc} onChange={(e) => { localStorage.setItem("ekyb_loc", e.target.value); setLoc(e.target.value); }}>
                  {Object.entries(LOCATION_PRESETS).map(([k, v]) => <option key={k} value={k}>{v ? `Pretend: ${v.label}` : "Use my real location"}</option>)}
                </select>
              </label>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2 text-sm font-semibold">
              <Link href="/demo" target="_blank" className="rounded-xl bg-slate-100 px-3 py-2.5 text-center">Scenarios &amp; samples</Link>
              <Link href="/dev/sms" target="_blank" className="rounded-xl bg-slate-100 px-3 py-2.5 text-center">SMS outbox</Link>
              <Link href="/ops" target="_blank" className="col-span-2 rounded-xl bg-brand-700 px-3 py-2.5 text-center text-white">Open the ops console</Link>
              <button onClick={async () => { await api("/api/auth/logout", {}); window.location.reload(); }} className="col-span-2 rounded-xl bg-rose-50 px-3 py-2.5 text-center text-rose-700 ring-1 ring-rose-200">Start over with a new number</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button onClick={() => set(!on)} className="flex w-full items-center justify-between gap-3 text-left">
      <span>{label}</span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-brand-600" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${on ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}
