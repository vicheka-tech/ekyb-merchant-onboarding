"use client";
import { useEffect, useState } from "react";
import { Button, ErrorNote, Field, inputCls, api } from "../ui";
import { CameraCapture, LivenessCapture } from "../capture";
import { checkPhoto, type PhotoIssue } from "@/lib/photo-check";
import { DEMO } from "@/lib/brand";
import { PhotoIssues, PhotoLooksGood } from "../photo-feedback";
import {
  type View, type SetView, StepHeader, FileThumb, Row, titleCase,
  CATEGORIES, VOLUMES, PROVINCE_NAMES, ID_SAMPLES, DOC_SAMPLES, SELFIE_SAMPLES, SHOP_SAMPLES, LOCATION_PRESETS,
} from "./shared";

type UploadRes = { ok: boolean; app?: View; readError?: string; code?: string; fileId?: string; error?: string; prefill?: { businessName?: string; registrationNumber?: string; validUntil?: string; taxId?: string; owner?: string; idType?: string; fullName?: string; idNumber?: string; dob?: string; expiry?: string; sex?: string; readerError?: string } | null };

async function upload(kind: string, file: File | null, extra: Record<string, string | Blob | Blob[]> = {}) {
  const fd = new FormData();
  fd.set("kind", kind);
  if (file) fd.set("file", file);
  for (const [k, v] of Object.entries(extra)) {
    if (Array.isArray(v)) v.forEach((b) => fd.append(k, b));
    else fd.set(k, v);
  }
  return api<UploadRes>("/api/me/upload", fd);
}

export async function step(action: string, body: Record<string, unknown> = {}) {
  return api<{ ok: boolean; app?: View }>("/api/me/step", { action, ...body });
}

/** Shown after a photo is read: nothing moves on until the merchant taps Continue. */
function DoneCard({ title, sub, thumb, rows, onContinue, onRedo, redoLabel = "Retake" }: { title: string; sub?: string; thumb?: string; rows?: [string, string | undefined][]; onContinue: () => void; onRedo?: () => void; redoLabel?: string }) {
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white p-4 ring-1 ring-emerald-200">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-600 text-sm font-bold text-white">✓</span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-slate-900">{title}</div>
            {sub && <div className="text-sm text-slate-500">{sub}</div>}
          </div>
          {thumb && <FileThumb id={thumb} alt={title} className="h-14 w-14" />}
        </div>
        {rows && rows.some(([, v]) => v) && (
          <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
            {rows.filter(([, v]) => v).map(([k, v]) => <Row key={k} k={k} v={v} />)}
          </div>
        )}
      </div>
      <div className="sticky bottom-0 space-y-2 bg-gradient-to-t from-[#f5f7fb] via-[#f5f7fb] pb-4 pt-3">
        <Button className="w-full" onClick={onContinue}>Continue</Button>
        {onRedo && <Button variant="ghost" className="w-full" onClick={onRedo}>{redoLabel}</Button>}
      </div>
    </div>
  );
}

/* ---------------- 1. Business type ---------------- */
const TYPES = [
  { id: "individual", title: "Individual seller", desc: "Market stall, home business, Facebook or Telegram shop", needs: "Your ID, a selfie and a shop photo", icon: "M4 20v-1a6 6 0 0 1 12 0v1M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M18 8v6M15 11h6" },
  { id: "registered_shop", title: "Registered shop", desc: "Café, salon, phone repair shop with one owner", needs: "Patent certificate (or MOC registration), ID, selfie, shop photo", icon: "M3 9l1.5-5h15L21 9M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9M5 13v7h14v-7M10 20v-4h4v4" },
  { id: "company", title: "Company", desc: "Co., Ltd, Plc, mini-mart chain, trading company", needs: "MOC certificate, patent certificate, ID, selfie, shop photo. Co-owners verify on their own phone.", icon: "M4 21V5l8-3v19M12 21V9l8 3v9M2 21h20M7 8h2M7 12h2M7 16h2M15 14h2M15 18h2" },
] as const;

export function BusinessTypeStep({ view, setView }: { view: View; setView: SetView }) {
  const [pick, setPick] = useState<string | undefined>(view.businessType);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const cont = async () => {
    if (!pick) return;
    setBusy(true); setErr(undefined);
    const r = await step("set_business_type", { businessType: pick });
    setBusy(false);
    if (r.app) setView(r.app); else setErr(r.error);
  };
  return (
    <div>
      <StepHeader title="What kind of business do you have?" sub="This decides which papers we ask for. Most small shops only need their ID." />
      <div className="space-y-3">
        {TYPES.map((t) => {
          const sel = pick === t.id;
          return (
            <button
              key={t.id}
              disabled={busy}
              onClick={() => { setPick(t.id); setErr(undefined); }}
              className={`flex w-full items-start gap-4 rounded-3xl p-5 text-left ring-1 transition active:scale-[.99] ${sel ? "bg-brand-50 ring-2 ring-brand-500" : "bg-white ring-slate-200 hover:ring-brand-200"}`}
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between text-[17px] font-semibold text-slate-900">
                  {t.title}
                  <span className={`h-5 w-5 shrink-0 rounded-full border-2 ${sel ? "border-[6px] border-brand-600" : "border-slate-300"}`} />
                </span>
                <span className="mt-0.5 block text-sm text-slate-600">{t.desc}</span>
                <span className="mt-2 block text-xs text-slate-500">You&apos;ll need: {t.needs}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
      <div className="sticky bottom-0 mt-4 bg-gradient-to-t from-[#f5f7fb] via-[#f5f7fb] pb-4 pt-3">
        <Button className="w-full" disabled={!pick} loading={busy} onClick={cont}>Continue</Button>
      </div>
    </div>
  );
}

/* ---------------- 2. Documents ---------------- */
type DocKind = "moc_certificate" | "patent_certificate";
const DOC_INFO: Record<DocKind, { title: string; sub: string }> = {
  patent_certificate: { title: "Patent tax certificate", sub: "From the General Department of Taxation (GDT)" },
  moc_certificate: { title: "MOC certificate", sub: "Ministry of Commerce registration / incorporation" },
};

type DocFields = { businessName?: string; registrationNumber?: string; taxId?: string; owner?: string; validUntil?: string };
const DOC_FIELDS: Record<DocKind, [keyof DocFields, string][]> = {
  patent_certificate: [["businessName", "business name"], ["taxId", "tax ID"], ["owner", "owner name"], ["validUntil", "valid until"]],
  moc_certificate: [["businessName", "business name"], ["registrationNumber", "registration number"]],
};

function ManualDocForm({ kind, onSubmit, busy, initial }: { kind: DocKind; onSubmit: (f: Record<string, string>) => void; busy: boolean; initial?: DocFields | null }) {
  const [f, setF] = useState<Record<string, string>>(Object.fromEntries(Object.entries(initial ?? {}).filter(([, v]) => v)) as Record<string, string>);
  // Fields we read are marked; anything we couldn't read is left empty for typing
  const mark = (k: keyof DocFields) => (initial?.[k] ? "ring-2 ring-emerald-300" : "");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
      <p className="text-sm text-slate-600">{initial ? "Check these match your certificate. Fix anything that's wrong, and type anything that's missing." : "Type what's printed on the certificate. The bank will check it against your photo."}</p>
      <Field label="Business name"><input className={`${inputCls} ${mark("businessName")}`} defaultValue={initial?.businessName} onChange={set("businessName")} /></Field>
      {kind === "moc_certificate" ? (
        <Field label="Registration number"><input className={`${inputCls} ${mark("registrationNumber")}`} inputMode="numeric" defaultValue={initial?.registrationNumber} onChange={set("registrationNumber")} /></Field>
      ) : (
        <>
          <Field label="Tax ID (TIN)"><input className={`${inputCls} ${mark("taxId")}`} placeholder="E108-…" defaultValue={initial?.taxId} onChange={set("taxId")} /></Field>
          <Field label="Owner name (as printed)"><input className={`${inputCls} ${mark("owner")}`} defaultValue={initial?.owner} onChange={set("owner")} /></Field>
          <Field label="Valid until" hint="A patent is renewed by 31 March of the next year."><input type="date" className={`${inputCls} ${mark("validUntil")}`} defaultValue={initial?.validUntil} onChange={set("validUntil")} /></Field>
        </>
      )}
      <Button className="w-full" loading={busy} disabled={!f.businessName} onClick={() => onSubmit(f)}>{initial ? "Looks right, save" : "Save details"}</Button>
    </div>
  );
}

function DocSlot({ kind, view, setView, fresh, onRetake }: { kind: DocKind; view: View; setView: SetView; fresh?: boolean; onRetake?: () => void }) {
  const doc = view.documents.find((d) => d!.kind === kind);
  const [busy, setBusy] = useState(false);
  const [readErr, setReadErr] = useState<{ msg: string; fileId?: string; code?: string; issues?: PhotoIssue[] }>();
  const [photoOk, setPhotoOk] = useState(false);
  const [prefill, setPrefill] = useState<DocFields | null>(null);
  const [retake, setRetake] = useState(!!fresh);
  const [err, setErr] = useState<string>();

  const send = async (file: File | null, extra: Record<string, string> = {}) => {
    setBusy(true); setErr(undefined);
    const r = await upload(kind, file, extra);
    if (r.app) { setView(r.app); setReadErr(undefined); setPhotoOk(false); setRetake(false); }
    else if (r.readError && r.code === "unreadable" && file) {
      // Only complain about the photo if it really has a problem
      const q = await checkPhoto(file, "document");
      setPrefill(r.prefill ?? null);
      setReadErr({ msg: r.readError, fileId: r.fileId, code: r.code, issues: q.issues });
      setPhotoOk(q.ok);
    }
    else if (r.readError) setReadErr({ msg: r.readError, fileId: r.fileId, code: r.code });
    else setErr(r.error);
    setBusy(false);
  };
  const startOver = () => { setReadErr(undefined); setPhotoOk(false); setPrefill(null); };

  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="font-semibold text-slate-900">{DOC_INFO[kind].title}</div>
          <div className="text-xs text-slate-500">{DOC_INFO[kind].sub}</div>
        </div>
        {doc && !retake && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">✓ Added</span>}
      </div>
      {doc && !retake ? (
        <div className="flex items-center gap-3">
          <FileThumb id={doc.fileId} alt={DOC_INFO[kind].title} className="h-20 w-16" />
          <div className="min-w-0 flex-1 text-sm">
            <div className="truncate font-semibold">{titleCase(doc.businessName)}</div>
            <div className="text-slate-500">{doc.manual ? "Typed by you" : "We read this for you"}</div>
          </div>
          <Button variant="ghost" className="min-h-10 px-3 text-sm" onClick={() => (onRetake ? onRetake() : setRetake(true))}>Retake</Button>
        </div>
      ) : readErr && photoOk ? (
        <>
          <PhotoLooksGood thing="certificate" read={!!prefill} missing={DOC_FIELDS[kind].filter(([k]) => !prefill?.[k]).map(([, l]) => l)} onRetake={startOver} />
          <ManualDocForm key={readErr.fileId} kind={kind} initial={prefill} busy={busy} onSubmit={(f) => send(null, { fileId: readErr.fileId ?? "", manual: JSON.stringify(f) })} />
        </>
      ) : (
        <>
          {readErr?.issues?.length ? (
            <PhotoIssues issues={readErr.issues} thing="page" />
          ) : readErr && (
            <div className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
              {readErr.msg}
            </div>
          )}
          <CameraCapture facing="environment" overlay="document" busy={busy} onFile={(f) => send(f)} samples={DOC_SAMPLES[kind]} />
          {busy && <p className="mt-2 text-center text-sm font-medium text-slate-600">Reading your certificate… this takes a few seconds</p>}
        </>
      )}
      <div className="mt-2"><ErrorNote>{err}</ErrorNote></div>
    </div>
  );
}

export function DocumentsStep({ view, setView, onContinue }: { view: View; setView: SetView; onContinue?: () => void }) {
  const isCompany = view.businessType === "company";
  const has = (k: DocKind) => view.documents.some((d) => d!.kind === k);
  const [shopDoc, setShopDoc] = useState<DocKind>(has("moc_certificate") && !has("patent_certificate") ? "moc_certificate" : "patent_certificate");
  const [redo, setRedo] = useState<DocKind | null>(null);
  const [hold, setHold] = useState<DocKind | null>(null); // just added: stay here until they tap Next
  const ready = isCompany ? has("moc_certificate") && has("patent_certificate") : has(shopDoc);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  // Companies: one certificate per screen. MOC first, then patent, then a short summary.
  const companyOrder: DocKind[] = ["moc_certificate", "patent_certificate"];
  const current: DocKind | null = isCompany ? (redo ?? hold ?? companyOrder.find((k) => !has(k)) ?? null) : null;
  const n = current ? companyOrder.indexOf(current) + 1 : 0;

  const cont = async () => {
    if (onContinue) return onContinue();
    setBusy(true);
    const r = await step("documents_uploaded");
    setBusy(false);
    if (r.app) setView(r.app); else setErr(r.error);
  };

  if (isCompany && current) {
    return (
      <div>
        <StepHeader
          title={current === "moc_certificate" ? "Your MOC certificate of incorporation" : "Now your patent tax certificate"}
          sub={`Certificate ${n} of 2. Take a photo or upload one. We'll fill in the details we can read, and you check them.`}
        />
        <DocSlot key={`${current}-${hold === current ? "added" : "new"}`} kind={current} view={view} setView={(v) => { setView(v); setRedo(null); setHold(current); }} fresh={hold !== current} onRetake={() => { setHold(null); setRedo(current); }} />
        {hold === current && has(current) ? (
          <div className="sticky bottom-0 mt-4 bg-gradient-to-t from-[#f5f7fb] via-[#f5f7fb] pb-4 pt-3">
            <Button className="w-full" onClick={() => setHold(null)}>{n === 1 ? "Next" : "Continue"}</Button>
          </div>
        ) : redo && <Button variant="secondary" className="mt-3 w-full" onClick={() => setRedo(null)}>Keep the current photo</Button>}
        {current === "moc_certificate" && (
          <p className="mt-4 rounded-2xl bg-brand-50 p-3 text-sm text-brand-900">
            No need for shareholder lists or board papers. We look up your directors and owners with the Ministry of Commerce.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <StepHeader title={isCompany ? "Both certificates added" : "Add your business papers"} sub={isCompany ? "Tap Retake if a photo is blurry." : "Take a photo or upload one. We'll fill in the details we can read, and you check them."} />
      {!isCompany && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 text-sm font-semibold">
          {(["patent_certificate", "moc_certificate"] as DocKind[]).map((k) => (
            <button key={k} onClick={() => setShopDoc(k)} className={`rounded-xl px-3 py-2 ${shopDoc === k ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}>
              {k === "patent_certificate" ? "Patent certificate" : "MOC registration"}
            </button>
          ))}
        </div>
      )}
      <div className="space-y-3">
        {isCompany ? (
          companyOrder.map((k) => <DocSlot key={k} kind={k} view={view} setView={setView} onRetake={() => setRedo(k)} />)
        ) : (
          <DocSlot key={shopDoc} kind={shopDoc} view={view} setView={setView} />
        )}
      </div>
      <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
      <div className="sticky bottom-0 mt-6 bg-gradient-to-t from-[#f5f7fb] via-[#f5f7fb] pb-4 pt-3">
        <Button className="w-full" disabled={!ready} loading={busy} onClick={cont}>Continue</Button>
      </div>
    </div>
  );
}

/* ---------------- 3. Confirm documents ---------------- */
export function ConfirmDocumentsStep({ view, setView, onBack }: { view: View; setView: SetView; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const docs = view.documents.filter(Boolean);
  return (
    <div>
      <StepHeader title="Is this right?" sub="This is what we read from your papers." />
      <div className="space-y-4">
        {docs.map((d) => (
          <div key={d!.kind} className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <div className="mb-2 flex items-center gap-3">
              <FileThumb id={d!.fileId} alt="" className="h-14 w-11" />
              <div>
                <div className="font-semibold">{DOC_INFO[d!.kind as DocKind].title}</div>
                <div className="text-xs text-slate-500">{d!.manual ? "You typed these details" : "Read from your photo"}</div>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              <Row k="Business name" v={titleCase(d!.businessName)} />
              {d!.registrationNumber && <Row k="Registration number" v={d!.registrationNumber} />}
              {d!.taxId && <Row k="Tax ID" v={d!.taxId} />}
              {d!.owner && <Row k="Owner" v={titleCase(d!.owner)} />}
              {d!.validUntil && <Row k="Valid until" v={new Date(d!.validUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} />}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
      <div className="mt-6 space-y-2">
        <Button className="w-full" loading={busy} onClick={async () => {
          setBusy(true);
          const r = await step("confirm_documents");
          setBusy(false);
          if (r.app) setView(r.app); else setErr(r.error);
        }}>Yes, that&apos;s right</Button>
        <Button variant="secondary" className="w-full" onClick={onBack}>Something&apos;s wrong, upload again</Button>
      </div>
    </div>
  );
}

/* ---------------- 4. Business info (one question per screen) ---------------- */
const BIZ_QUESTIONS = ["name", "category", "volume", "location"] as const;

export function BusinessInfoStep({ view, setView, submitLabel = "Continue", startAtEnd = false }: { view: View; setView: SetView; submitLabel?: string; startAtEnd?: boolean }) {
  const docName = view.documents.find((d) => d?.businessName)?.businessName;
  const b = view.business;
  // Came back with the Back button? Open on the last question they answered, not the first.
  const [q, setQ] = useState(startAtEnd && b ? BIZ_QUESTIONS.length - 1 : 0);
  const [f, setF] = useState({
    shopName: b?.shopName ?? (docName ? titleCase(docName) : ""),
    category: b?.category ?? "",
    description: b?.description ?? "",
    monthlyVolumeUsd: b?.monthlyVolumeUsd ?? (null as number | null),
    province: b?.province ?? "Phnom Penh",
    address: b?.address ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const key = BIZ_QUESTIONS[q];
  const next = () => { setErr(undefined); setQ((x) => Math.min(x + 1, BIZ_QUESTIONS.length - 1)); window.scrollTo({ top: 0 }); };
  const save = async () => {
    setBusy(true); setErr(undefined);
    const r = await step("save_business", { business: f });
    setBusy(false);
    if (r.app) setView(r.app); else setErr(r.error);
  };
  const canNext = key === "name" ? f.shopName.trim().length > 1 : key === "category" ? !!f.category : key === "volume" ? f.monthlyVolumeUsd != null : f.address.trim().length > 2;

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <div className="mb-3 flex items-center gap-2">
        {BIZ_QUESTIONS.map((x, i) => <span key={x} className={`h-1 flex-1 rounded-full ${i <= q ? "bg-brand-500" : "bg-slate-200"}`} />)}
      </div>
      {q > 0 && <button onClick={() => setQ(q - 1)} className="mb-2 self-start text-sm font-semibold text-brand-700">‹ Previous question</button>}

      {key === "name" && (
        <>
          <StepHeader title="What's your shop called?" sub="The name customers see when they pay you." />
          <input autoFocus className={inputCls} value={f.shopName} onChange={(e) => setF({ ...f, shopName: e.target.value })} onKeyDown={(e) => e.key === "Enter" && canNext && next()} placeholder="e.g. Sophea's Noodle House" />
        </>
      )}
      {key === "category" && (
        <>
          <StepHeader title="What do you sell?" sub="Pick the closest one." />
          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((c) => (
              <button key={c} onClick={() => setF({ ...f, category: c })} className={`min-h-14 rounded-2xl px-3 py-3 text-left text-[15px] font-medium ring-1 transition active:scale-[.98] ${f.category === c ? "bg-brand-50 text-brand-900 ring-2 ring-brand-500" : "bg-white text-slate-700 ring-slate-200"}`}>{c}</button>
            ))}
          </div>
        </>
      )}
      {key === "volume" && (
        <>
          <StepHeader title="About how much money goes through the shop each month?" sub="A rough guess is fine. It helps us set the right limits." />
          <div className="grid grid-cols-1 gap-2">
            {VOLUMES.map((v) => (
              <button key={v.value} onClick={() => setF({ ...f, monthlyVolumeUsd: v.value })} className={`flex min-h-14 items-center justify-between rounded-2xl px-4 py-3 text-left text-[16px] font-medium ring-1 ${f.monthlyVolumeUsd === v.value ? "bg-brand-50 text-brand-900 ring-2 ring-brand-500" : "bg-white text-slate-700 ring-slate-200"}`}>
                {v.label}
                <span className={`h-5 w-5 rounded-full border-2 ${f.monthlyVolumeUsd === v.value ? "border-[6px] border-brand-600" : "border-slate-300"}`} />
              </button>
            ))}
          </div>
        </>
      )}
      {key === "location" && (
        <>
          <StepHeader title="Where is the shop?" sub="We'll check this against your shop photo later." />
          <div className="space-y-4">
            <Field label="Province">
              <select className={inputCls} value={f.province} onChange={(e) => setF({ ...f, province: e.target.value })}>
                {PROVINCE_NAMES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Street, village or market" hint="e.g. Stall 24, Orussey Market">
              <input className={inputCls} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
            </Field>
          </div>
        </>
      )}
      <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
      <div className="sticky bottom-0 mt-auto bg-gradient-to-t from-[#f5f7fb] via-[#f5f7fb] pb-4 pt-6">
        <Button className="w-full" disabled={!canNext} loading={busy} onClick={key === "location" ? save : next}>{key === "location" ? submitLabel : "Next"}</Button>
      </div>
    </div>
  );
}

/* ---------------- 5. ID scan ---------------- */
type IdFields = { fullName?: string; idNumber?: string; dob?: string; expiry?: string; sex?: string; idType?: string };

function ManualIdForm({ onSubmit, busy, idType, initial }: { onSubmit: (f: Record<string, string>) => void; busy: boolean; idType: string; initial?: IdFields | null }) {
  const [f, setF] = useState<Record<string, string>>({ idType, ...Object.fromEntries(Object.entries(initial ?? {}).filter(([, v]) => v)) as Record<string, string> });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const read = !!initial;
  // Fields we read are marked; anything we couldn't read is left empty for typing
  const mark = (k: keyof IdFields) => (read && initial?.[k] ? "ring-2 ring-emerald-300" : "");
  return (
    <div className="space-y-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
      <p className="text-sm text-slate-600">
        {read ? "Check these match your card. Fix anything that's wrong." : `Type the details exactly as they appear on your ${idType === "passport" ? "passport" : "ID card"}.`}
      </p>
      <Field label="Full name (Latin letters)"><input className={`${inputCls} ${mark("fullName")}`} defaultValue={initial?.fullName} onChange={set("fullName")} /></Field>
      <Field label={idType === "passport" ? "Passport number" : "ID number"}><input className={`${inputCls} ${mark("idNumber")}`} defaultValue={initial?.idNumber} onChange={set("idNumber")} /></Field>
      <Field label="Date of birth"><input type="date" className={`${inputCls} ${mark("dob")}`} defaultValue={initial?.dob} onChange={set("dob")} /></Field>
      <Field label="Expiry date"><input type="date" className={`${inputCls} ${mark("expiry")}`} defaultValue={initial?.expiry} onChange={set("expiry")} /></Field>
      <Button className="w-full" loading={busy} disabled={!f.fullName || !f.idNumber} onClick={() => onSubmit(f)}>{read ? "Looks right, continue" : "Save details"}</Button>
    </div>
  );
}

export function IdScanStep({ setView, uploadFn = upload, onDone }: { setView?: SetView; uploadFn?: typeof upload; onDone?: () => void }) {
  const [idType, setIdType] = useState<"national_id" | "passport">("national_id");
  const [busy, setBusy] = useState(false);
  const [readErr, setReadErr] = useState<{ msg: string; fileId?: string; code?: string; issues?: PhotoIssue[] }>();
  const [photoOk, setPhotoOk] = useState(false);
  const [prefill, setPrefill] = useState<IdFields | null>(null);
  const [done, setDone] = useState<{ app?: View } | null>(null);
  const [readerDown, setReaderDown] = useState<string | null>(null);
  const [err, setErr] = useState<string>();
  const finish = (app?: View) => { if (app && setView) setView(app); onDone?.(); };
  const thing = idType === "passport" ? "passport" : "ID card";
  const send = async (file: File | null, extra: Record<string, string> = {}) => {
    setBusy(true); setErr(undefined);
    const r = await uploadFn("id", file, extra);
    const code = r.code ?? "unreadable";
    // Typed or checked details: they already tapped a button, so carry on. Read from a photo: show it first.
    if (r.ok) { if (extra.manual) finish(r.app); else setDone({ app: r.app }); }
    else if (r.readError && code === "unreadable" && file) {
      // Always check the photo first: blur, glare or a cut-off card means "retake",
      // even if we could still read some of it. A clear photo goes straight to the details.
      const q = await checkPhoto(file, idType === "passport" ? "passport" : "card");
      const p = r.prefill;
      const read = p && !p.readerError && (p.fullName || p.idNumber || p.dob || p.expiry) ? p : null;
      setReaderDown(p?.readerError ?? null);
      if (read && (read.idType === "passport" || read.idType === "national_id")) setIdType(read.idType);
      setPrefill(read);
      setReadErr({ msg: r.readError, fileId: r.fileId, code, issues: q.issues });
      setPhotoOk(q.ok);
    }
    else if (r.readError) setReadErr({ msg: r.readError, fileId: r.fileId, code });
    else setErr(r.error);
    setBusy(false);
  };
  const startOver = () => { setReadErr(undefined); setPhotoOk(false); setPrefill(null); setErr(undefined); setDone(null); };
  if (done) {
    const id = done.app?.idDoc;
    return (
      <div>
        <StepHeader title={`We read your ${id?.idType === "passport" ? "passport" : thing}`} sub="Check it's you, then continue." />
        <DoneCard title={titleCase(id?.fullName) || "ID added"} sub={id?.idType === "passport" ? "Passport" : "Khmer ID card"} thumb={id?.fileId} rows={[[id?.idType === "passport" ? "Passport number" : "ID number", id?.idNumber], ["Date of birth", id?.dob], ["Expiry date", id?.expiry]]} onContinue={() => finish(done.app)} onRedo={startOver} redoLabel="Scan again" />
      </div>
    );
  }
  return (
    <div>
      <StepHeader title={idType === "passport" ? "Scan your passport" : "Scan the front of your ID card"} sub={idType === "passport" ? "Open it at the photo page. Lay it flat in good light, with the two lines of letters and <<< at the bottom in the frame." : "Lay it flat in good light. Make sure all four corners are in the frame and there's no glare."} />
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 text-sm font-semibold">
        {(["national_id", "passport"] as const).map((k) => (
          // Each tab starts clean: a message about the ID card photo never shows on Passport
          <button key={k} onClick={() => { if (k !== idType) { setIdType(k); startOver(); } }} className={`rounded-xl px-3 py-2 ${idType === k ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}>{k === "passport" ? "Passport" : "Khmer ID card"}</button>
        ))}
      </div>
      {readErr && photoOk ? (
        <>
          <PhotoLooksGood thing={thing} read={!!prefill} onRetake={startOver} />
          <ManualIdForm key={readErr.fileId} idType={idType} initial={prefill} busy={busy} onSubmit={(f) => send(null, { fileId: readErr.fileId ?? "", manual: JSON.stringify({ ...f, sex: prefill?.sex ?? "" }) })} />
        </>
      ) : (
        <>
          {readErr?.issues?.length ? (
            <PhotoIssues issues={readErr.issues} thing={thing} />
          ) : readErr && (
            <div className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
              {readErr.msg}
            </div>
          )}
          <CameraCapture key={idType} facing="environment" overlay="card" busy={busy} onFile={(f) => send(f)} samples={ID_SAMPLES} />
          {busy && <p className="mt-2 text-center text-sm font-medium text-slate-600">Reading your {thing}… this takes a few seconds</p>}
        </>
      )}
      {DEMO && readerDown && (
        <p className="mt-3 rounded-2xl bg-rose-50 p-3 text-xs text-rose-800 ring-1 ring-rose-200">
          Demo note: auto-fill is off because the ID reader couldn&apos;t start ({readerDown}). Check the terminal for how to fix it, then restart the app.
        </p>
      )}
      <div className="mt-3"><ErrorNote>{err}</ErrorNote></div>
      <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        Your ID is encrypted and only used to open your account.
      </p>
    </div>
  );
}

/* ---------------- 6. Selfie ---------------- */
export function SelfieStep({ view, setView, uploadFn = upload, onDone, firstName }: { view?: View; setView?: SetView; uploadFn?: typeof upload; onDone?: () => void; firstName?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [done, setDone] = useState<{ app?: View } | null>(null);
  const name = firstName ?? titleCase(view?.idDoc?.fullName?.split(" ").slice(-1)[0]);
  if (done) {
    return (
      <div>
        <StepHeader title="Selfie done" sub="Thanks! That's the hardest part over." />
        <DoneCard title="Selfie saved" sub="Your face check is complete." onContinue={() => { if (done.app && setView) setView(done.app); onDone?.(); }} onRedo={() => setDone(null)} redoLabel="Take it again" />
      </div>
    );
  }
  return (
    <div>
      <StepHeader title={name ? `Thanks, ${name}. Now a quick selfie` : "Now a quick selfie"} sub="We check it's really you, live, and that your face matches your ID. It takes about 8 seconds." />
      <LivenessCapture busy={busy} samples={SELFIE_SAMPLES} onDone={async (r) => {
        setBusy(true); setErr(undefined);
        const res = await uploadFn("selfie", r.main, { method: r.method, motion: String(r.motion), frame: r.frames });
        setBusy(false);
        if (res.ok) setDone({ app: res.app }); else setErr(res.error);
      }} />
      <div className="mt-3"><ErrorNote>{err}</ErrorNote></div>
    </div>
  );
}

/* ---------------- 7. Co-owners ---------------- */
type CoView = View["coOwners"][number];

/** One co-owner: send the link, then see who it went to, whether they've verified, and copy the link. */
function CoOwnerCard({ name, percent, co, busy, onSend, onRemove }: { name: string; percent: number; co?: CoView; busy: boolean; onSend: (phone: string) => void; onRemove?: () => void }) {
  const [phone, setPhone] = useState("");
  const [edit, setEdit] = useState(!co);
  const [copied, setCopied] = useState(false);
  const link = co ? `${typeof window === "undefined" ? "" : window.location.origin}/co/${co.token}` : "";
  const done = co?.status === "completed";
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { window.prompt("Copy this link", link); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{name.split(" ").map((x) => x[0]).join("").slice(0, 2)}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{titleCase(name)}</div>
          <div className="text-xs text-slate-500">Owns {percent}%</div>
        </div>
        {co && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{done ? "✓ Verified" : "Waiting for them"}</span>}
      </div>
      {co && !edit && (
        <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm">
          <div className="text-slate-600">{done ? "They confirmed their ID and selfie." : <>Link sent by SMS to <b className="text-slate-900">{co.phone.replace(/^\+855/, "0")}</b>. They open it on their phone and confirm with the code we text them.</>}</div>
          {!done && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" className="min-h-10 px-3 text-sm" onClick={copy}>{copied ? "✓ Copied" : "Copy link"}</Button>
              <Button variant="ghost" className="min-h-10 px-3 text-sm" loading={busy} onClick={() => onSend(co.phone)}>Resend SMS</Button>
              <Button variant="ghost" className="min-h-10 px-3 text-sm" onClick={() => setEdit(true)}>Change number</Button>
              {onRemove && <Button variant="ghost" className="min-h-10 px-3 text-sm text-rose-700" onClick={onRemove}>Remove</Button>}
            </div>
          )}
        </div>
      )}
      {!done && edit && (
        <div className="mt-3 flex gap-2">
          <input className={`${inputCls} py-2.5`} inputMode="tel" placeholder="Their phone, e.g. 012 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Button className="min-h-0 shrink-0 px-4" loading={busy} disabled={phone.replace(/\D/g, "").length < 6} onClick={() => { onSend(phone); setEdit(false); setPhone(""); }}>Send link</Button>
        </div>
      )}
    </div>
  );
}

export function CoOwnersStep({ view, setView, submitted }: { view: View; setView: SetView; submitted?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string>();
  const [none, setNone] = useState(view.noOtherOwners);
  const [add, setAdd] = useState({ name: "", percent: "", phone: "" });
  const declared = view.ownersSource === "declared";
  const req = view.requiredCoOwners;
  const allInvited = req.every((r) => view.coOwners.some((c) => c.name === r.name));
  const total = req.reduce((s, r) => s + r.percent, 0);
  const call = async (key: string, body: Record<string, unknown>) => {
    setBusy(key); setErr(undefined);
    const res = await api<{ app?: View }>("/api/me/coowners", body);
    setBusy(null);
    if (res.app) { setView(res.app); return true; }
    setErr(res.error); return false;
  };
  const canContinue = declared ? (req.length > 0 ? allInvited : none) : allInvited;
  return (
    <div>
      {!submitted && (declared ? (
        <StepHeader title="Who else owns the company?" sub="We couldn't find your company's shareholder list at the Ministry of Commerce. Add everyone else who owns 25% or more. Each one gets a link to confirm it's them, on their own phone." />
      ) : (
        <StepHeader title="Invite your co-owners" sub="The Ministry of Commerce lists these people as owning 25% or more. Each one gets a link to confirm it's them, on their own phone." />
      ))}
      <div className="space-y-3">
        {req.map((r) => (
          <CoOwnerCard key={r.name} name={r.name} percent={r.percent} co={view.coOwners.find((c) => c.name === r.name)} busy={busy === r.name}
            onSend={(phone) => call(r.name, { name: r.name, percent: r.percent, phone })}
            onRemove={declared && !submitted ? () => call(`rm-${r.name}`, { remove: r.name }) : undefined} />
        ))}
        {!declared && req.length === 0 && (
          <div className="rounded-3xl bg-white p-5 text-sm text-slate-600 ring-1 ring-slate-200">The Ministry of Commerce lists no other owners with 25% or more. You can carry on.</div>
        )}
        {declared && !submitted && (
          <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
            <div className="mb-3 font-semibold">{req.length ? "Add another co-owner" : "Add a co-owner"}</div>
            <div className="space-y-3">
              <Field label="Full name (as on their ID)"><input className={inputCls} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} placeholder="e.g. Lim Sreymom" /></Field>
              <div className="grid grid-cols-[1fr_2fr] gap-2">
                <Field label="Share (%)"><input className={inputCls} inputMode="decimal" value={add.percent} onChange={(e) => setAdd({ ...add, percent: e.target.value.replace(/[^\d.]/g, "") })} placeholder="25–100" /></Field>
                <Field label="Their phone"><input className={inputCls} inputMode="tel" value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} placeholder="012 345 678" /></Field>
              </div>
              <Button className="w-full" loading={busy === "add"} disabled={add.name.trim().length < 3 || !add.percent || add.phone.replace(/\D/g, "").length < 6}
                onClick={async () => { if (await call("add", { name: add.name, percent: Number(add.percent), phone: add.phone })) { setAdd({ name: "", percent: "", phone: "" }); setNone(false); } }}>Send link</Button>
            </div>
            {req.length > 0 && <p className="mt-2 text-xs text-slate-500">Shares added so far: {total}%.</p>}
          </div>
        )}
        {declared && !submitted && req.length === 0 && (
          <label className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={none} onChange={(e) => setNone(e.target.checked)} />
            <span>Nobody else owns 25% or more of the company.</span>
          </label>
        )}
      </div>
      <div className="mt-3"><ErrorNote>{err}</ErrorNote></div>
      {!submitted && (
        <div className="mt-6">
          {req.length > 0 && <p className="mb-3 text-center text-xs text-slate-500">You don&apos;t have to wait. Carry on, and we&apos;ll finish once they&apos;ve verified.</p>}
          <Button className="w-full" disabled={!canContinue} loading={busy === "ack"} onClick={async () => {
            setBusy("ack"); setErr(undefined);
            const r = await step("ack_coowners", { none: declared && req.length === 0 && none });
            setBusy(null);
            if (r.app) setView(r.app); else setErr(r.error);
          }}>Continue</Button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 8. Shop photo ---------------- */
type Loc = { lat: number; lng: number; accuracy: number } | { error: string } | null;

export function useLocation() {
  const [loc, setLoc] = useState<Loc>(null);
  const p = LOCATION_PRESETS.real; // always the phone's real location
  useEffect(() => {
    if (p) return;
    if (!navigator.geolocation) { setLoc({ error: "This browser can't share location" }); return; }
    const id = navigator.geolocation.watchPosition(
      (pos) => setLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (e) => setLoc({ error: !window.isSecureContext ? "This page isn't on a secure (HTTPS) link, so your phone won't share its location" : e.code === 1 ? "Location permission was denied" : e.code === 3 ? "Location timed out" : "Location unavailable" }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [p]);
  return p ? ({ lat: p.lat + (Math.random() - 0.5) * 0.002, lng: p.lng + (Math.random() - 0.5) * 0.002, accuracy: 14, preset: p.label } as const) : loc;
}

export function ShopPhotoStep({ setView }: { setView: SetView }) {
  const loc = useLocation();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const ok = loc && "lat" in loc;
  const [done, setDone] = useState<View | null>(null);
  if (done) {
    return (
      <div>
        <StepHeader title="Shop photo added" sub="Looks good. You're nearly there." />
        <DoneCard title="Shop photo saved" sub={done.shop?.lat != null ? "With your shop's location" : "Without location"} thumb={done.shop?.fileId} onContinue={() => setView(done)} onRedo={() => setDone(null)} />
      </div>
    );
  }
  return (
    <div>
      <StepHeader title="Take a photo of your shop" sub="Stand outside so we can see the front of your shop or stall. We use your phone's location to confirm where it is, instead of asking for a utility bill." />
      <div className={`mb-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${ok ? "bg-emerald-50 text-emerald-800" : loc ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-600"}`}>
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z" /></svg>
        {ok ? (
          <span>Location on · accurate to about {Math.round(loc.accuracy)} m{"preset" in loc && <em className="not-italic text-emerald-600"> (demo: {loc.preset})</em>}</span>
        ) : loc ? (
          <span>{(loc as { error: string }).error}. You can still continue, but turning location on makes approval faster.</span>
        ) : (
          <span>Finding your location… allow location when your phone asks.</span>
        )}
      </div>
      <CameraCapture facing="environment" overlay="scene" busy={busy} samples={SHOP_SAMPLES} onFile={async (f) => {
        setBusy(true); setErr(undefined);
        const extra: Record<string, string> = ok ? { lat: String(loc.lat), lng: String(loc.lng), accuracy: String(loc.accuracy) } : { locationError: loc && "error" in loc ? loc.error : "Location not available yet" };
        const r = await upload("shop", f, extra);
        setBusy(false);
        if (r.app) setDone(r.app); else setErr(r.error);
      }} />
      <div className="mt-3"><ErrorNote>{err}</ErrorNote></div>
    </div>
  );
}

/* ---------------- 9. Review ---------------- */
function Section({ title, to, goto, children }: { title: string; to: string; goto: (s: string) => void; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <button onClick={() => goto(to)} className="text-sm font-semibold text-brand-700">Change</button>
      </div>
      {children}
    </div>
  );
}

export function ReviewStep({ view, setView, goto }: { view: View; setView: SetView; goto: (s: string) => void }) {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const typeLabel = { individual: "Individual seller", registered_shop: "Registered shop", company: "Company" }[view.businessType ?? "individual"];
  return (
    <div>
      <StepHeader title="Check and submit" sub="Make sure everything looks right." />
      <div className="space-y-3">
        <Section goto={goto} title="Business" to="business_type">
          <div className="divide-y divide-slate-100">
            <Row k="Type" v={typeLabel} />
            {view.documents.map((d) => <Row key={d!.kind} k={DOC_INFO[d!.kind as DocKind].title} v={titleCase(d!.businessName)} />)}
          </div>
        </Section>
        <Section goto={goto} title="About the business" to="business_info">
          <div className="divide-y divide-slate-100">
            <Row k="Shop name" v={view.business?.shopName} />
            <Row k="Sells" v={view.business?.category} />
            <Row k="Monthly sales" v={VOLUMES.find((v) => v.value === view.business?.monthlyVolumeUsd)?.label} />
            <Row k="Location" v={[view.business?.address, view.business?.province].filter(Boolean).join(", ")} />
          </div>
        </Section>
        <Section goto={goto} title="You" to="id_scan">
          <div className="flex items-center gap-3 pt-2">
            {view.idDoc && <FileThumb id={view.idDoc.fileId} alt="ID" className="h-14 w-20" />}
            {view.selfie && <FileThumb id={view.selfie.fileId} alt="Selfie" className="h-14 w-14 rounded-full" />}
            <div className="text-sm">
              <div className="font-semibold">{titleCase(view.idDoc?.fullName)}</div>
              <div className="text-slate-500">{view.idDoc?.idType === "passport" ? "Passport" : "ID"} {view.idDoc?.idNumber}</div>
            </div>
          </div>
        </Section>
        {view.businessType === "company" && (
          <Section goto={goto} title="Co-owners" to="co_owners">
            {view.coOwners.length ? view.coOwners.map((c) => <Row key={c.name} k={`${titleCase(c.name)} (${c.percent}%)`} v={c.status === "completed" ? "Verified" : "Link sent"} />) : <p className="py-2 text-sm text-slate-500">None needed</p>}
          </Section>
        )}
        <Section goto={goto} title="Shop photo" to="shop_photo">
          <div className="flex items-center gap-3 pt-2">
            {view.shop && <FileThumb id={view.shop.fileId} alt="Shop" className="h-16 w-24" />}
            <span className="text-sm text-slate-600">{view.shop?.lat != null ? "📍 Location captured" : "No location"}</span>
          </div>
        </Section>
      </div>
      <label className="mt-5 flex items-start gap-3 rounded-2xl bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 accent-brand-700" />
        <span>I confirm this information is true, and I agree to the Merchant Terms and for the bank to check my details with the Ministry of Commerce and the tax department.</span>
      </label>
      <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
      <div className="sticky bottom-0 mt-4 bg-gradient-to-t from-[#f5f7fb] via-[#f5f7fb] pb-4 pt-3">
        <Button className="w-full" disabled={!agree} loading={busy} onClick={async () => {
          setBusy(true); setErr(undefined);
          const r = await step("submit");
          setBusy(false);
          if (r.app) setView(r.app); else setErr(r.error);
        }}>Submit application</Button>
      </div>
    </div>
  );
}
