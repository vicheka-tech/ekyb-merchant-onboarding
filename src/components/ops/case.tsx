"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { Application, AuditEntry, CheckResult } from "@/lib/types";
import { Button, ErrorNote, Spinner, api, inputCls, timeAgo } from "../ui";
import { StatusPill, TYPE_LABEL, useOfficer } from "./shell";

const ShopMap = dynamic(() => import("./map"), { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-xl bg-slate-100" /> });

type Company = { registrationNumber: string; name: string; type: string; status: string; incorporated: string; address: string; taxId: string; directors: string[]; shareholders: { name: string; percent: number }[] };
type Data = { app: Application; audit: AuditEntry[]; company: Company | null; requiredCoOwners: { name: string; percent: number }[]; province: { name: string; lat: number; lng: number; radiusKm: number } | null; error?: string };

const ITEM_LABEL: Record<string, string> = { documents: "business documents", extra_document: "an extra document", id_scan: "ID scan", selfie: "selfie", shop_photo: "shop photo", business_info: "business details" };
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const tc = (s?: string) => (s ?? "").toLowerCase().replace(/(^|[^a-z'’\u00c0-\u024f])([a-z])/g, (_, a, b) => a + b.toUpperCase());

export function CaseView() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [action, setAction] = useState<null | "approve" | "reject" | "request_info">(null);
  const load = useCallback(async (poll = false) => {
    const r = await api<Data>(`/api/ops/applications/${id}${poll ? "?poll=1" : ""}`);
    if (!poll || !r.error) setData(r);
  }, [id]);
  useEffect(() => { load(); }, [load]);
  // Live refresh while the case is open (e.g. a co-owner finishes, or the merchant sends what was asked)
  const isOpen = !!data?.app && ["pending_review", "awaiting_coowners", "info_requested"].includes(data.app.status);
  useEffect(() => {
    if (!isOpen || action) return;
    const t = setInterval(() => load(true), 8000);
    return () => clearInterval(t);
  }, [isOpen, action, load]);
  const officer = useOfficer();
  const [assigning, setAssigning] = useState(false);
  const assign = async (release = false) => {
    setAssigning(true);
    await api(`/api/ops/applications/${id}/assign`, { release });
    setAssigning(false);
    load(true);
  };

  if (!data) return <div className="grid h-64 place-items-center"><Spinner className="h-8 w-8 text-brand-700" /></div>;
  if (data.error) return <ErrorNote>{data.error}</ErrorNote>;
  const { app, audit, company } = data;
  const d = app.data;
  const fails = app.checks.filter((c) => c.status === "fail");
  const warns = app.checks.filter((c) => c.status === "warn");
  const passes = app.checks.filter((c) => c.status === "pass");
  const open = ["pending_review", "awaiting_coowners", "info_requested"].includes(app.status);
  const name = d.business?.shopName ?? tc(d.documents?.[0]?.businessName) ?? "(no name)";
  const img = (fid?: string, alt = "", cls = "") =>
    fid ? (
      <img src={`/api/files/${fid}`} alt={alt} onClick={() => setZoom(fid)} className={`cursor-zoom-in rounded-xl bg-slate-100 object-cover ring-1 ring-slate-200 transition hover:ring-brand-400 ${cls}`} />
    ) : <div className={`grid place-items-center rounded-xl bg-slate-100 text-xs text-slate-400 ${cls}`}>None</div>;

  return (
    <div className="space-y-5">
      <Link href="/ops" className="text-sm font-semibold text-brand-700">‹ All applications</Link>

      {/* Header */}
      <div className="sticky top-14 z-[999] -mx-4 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h1 className="truncate text-2xl font-bold tracking-tight">{name}</h1>
              <StatusPill status={app.status} />
            </div>
            <div className="mt-0.5 text-sm text-slate-500">
              {app.ref} · {TYPE_LABEL[d.businessType ?? ""]} · {d.business?.province ?? "—"} · submitted {fmt(app.submittedAt)} ({timeAgo(app.submittedAt)}) · {app.phone.replace("+855", "0")}
            </div>
          </div>
          <div className="ml-auto flex gap-2">
            {open && (d.assignedTo ? (
              <span className="flex items-center gap-2 text-sm text-slate-600">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-900">{d.assignedTo.name.split(" ").map((x) => x[0]).join("")}</span>
                {d.assignedTo.name === officer?.name ? "Assigned to you" : `${d.assignedTo.name} is on this`}
                <button disabled={assigning} className="font-semibold text-brand-700" onClick={() => assign(d.assignedTo!.name === officer?.name)}>{d.assignedTo.name === officer?.name ? "Release" : "Take over"}</button>
              </span>
            ) : (
              <Button variant="ghost" className="min-h-10 px-3 text-sm" loading={assigning} onClick={() => assign()}>Assign to me</Button>
            ))}
            {open ? (
              <>
                <Button variant="secondary" className="min-h-10 px-4 text-sm" onClick={() => setAction("request_info")}>Ask for more info</Button>
                <Button variant="danger" className="min-h-10 px-4 text-sm" onClick={() => setAction("reject")}>Reject</Button>
                <Button variant="success" className="min-h-10 px-4 text-sm" onClick={() => setAction("approve")}>Approve</Button>
              </>
            ) : (
              <span className="text-sm text-slate-500">{app.decidedBy ? `Decided by ${app.decidedBy} · ${fmt(app.decidedAt)}` : ""}</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_1fr]">
        {/* Left: what needs a look */}
        <div className="space-y-4 lg:sticky lg:top-36 lg:self-start">
          <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <h2 className="font-semibold">{fails.length + warns.length ? "What needs a look" : "Everything checked out"}</h2>
            {app.status === "awaiting_coowners" && <p className="mt-1 text-sm text-sky-800">Still waiting for co-owners to verify. Checks will re-run when they do.</p>}
            {app.status === "info_requested" && d.infoRequest && (
              <p className="mt-1 text-sm text-violet-800">Asked the merchant for: {d.infoRequest.items.map((i) => ITEM_LABEL[i] ?? i).join(", ")} ({d.infoRequest.requestedBy}, {timeAgo(d.infoRequest.requestedAt)}).</p>
            )}
            <ul className="mt-3 space-y-2">
              {[...fails, ...warns].map((c) => <Check key={c.key} c={c} />)}
            </ul>
            {fails.length + warns.length === 0 && <p className="mt-2 text-sm text-slate-600">No issues found.</p>}
          </section>
          <details className="group rounded-2xl bg-white p-4 ring-1 ring-slate-200" open={fails.length + warns.length === 0}>
            <summary className="cursor-pointer list-none font-semibold">
              <span className="text-emerald-700">✓</span> What checked out ({passes.length}) <span className="text-slate-400 group-open:hidden">›</span>
            </summary>
            <ul className="mt-3 space-y-2">{passes.map((c) => <Check key={c.key} c={c} />)}</ul>
          </details>
        </div>

        {/* Right: evidence */}
        <div className="space-y-5">
          <Card title="Applicant">
            <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
              <div>
                <Label>{d.idDoc?.idType === "passport" ? "Passport" : "Khmer ID"}{d.idDoc?.readFrom ? " · read from MRZ" : d.idDoc && !d.idDoc.templateMatch ? " · typed by hand" : ""}</Label>
                {img(d.idDoc?.fileId, "ID", "aspect-[1.586] w-full")}
              </div>
              <div>
                <Label>Selfie{d.selfie ? (d.selfie.faceMatch.passed ? " · matches the ID" : " · doesn't match the ID") : ""}</Label>
                <div className="flex gap-2">
                  {img(d.selfie?.fileId, "Selfie", "aspect-[3/4] w-1/2")}
                  <div className="grid w-1/2 grid-cols-2 gap-1.5 content-start">
                    {d.selfie?.extraFileIds.map((f) => <span key={f}>{img(f, "Live check frame", "aspect-[3/4] w-full")}</span>)}
                  </div>
                </div>
                {d.selfie && <p className="mt-1 text-xs text-slate-500">{d.selfie.liveness.method === "active" ? "Live check with head-turn prompts" : "Uploaded photo (no live check)"}</p>}
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
              <KV k="Name" v={d.idDoc?.fullName} />
              <KV k="ID number" v={d.idDoc?.idNumber} />
              <KV k="Date of birth" v={d.idDoc?.dob} />
              <KV k="Sex" v={d.idDoc?.sex} />
              <KV k="Expires" v={d.idDoc?.expiry} />
              <KV k="Address on ID" v={d.idDoc?.address} />
            </dl>
          </Card>

          {!!d.extraDocs?.length && (
            <Card title="Extra documents from the merchant">
              <div className="flex flex-wrap gap-3">
                {d.extraDocs.map((x) => <div key={x.fileId} className="text-xs text-slate-500">{img(x.fileId, "Extra document", "h-40 w-28")}<div className="mt-1">{fmt(x.uploadedAt)}</div></div>)}
              </div>
            </Card>
          )}

          {d.businessType !== "individual" && (
            <Card title="Business documents">
              <div className="grid gap-4 md:grid-cols-2">
                {(d.documents ?? []).map((doc) => (
                  <div key={doc.kind} className="flex gap-3">
                    {img(doc.fileId, doc.kind, "h-40 w-28 shrink-0")}
                    <div className="min-w-0 text-sm">
                      <div className="font-semibold">{doc.kind === "moc_certificate" ? "MOC certificate" : "Patent tax certificate"}</div>
                      <div className="text-xs text-slate-500">{doc.templateMatch ? "Read automatically" : doc.readFrom ? "Read from the photo" : "Typed by the merchant"}</div>
                      <dl className="mt-2 space-y-1">
                        <KV k="Name" v={doc.businessName} />
                        {doc.registrationNumber && <KV k="Reg. no." v={doc.registrationNumber} />}
                        {doc.taxId && <KV k="TIN" v={doc.taxId} />}
                        {doc.owner && <KV k="Owner" v={doc.owner} />}
                        {doc.validUntil && <KV k="Valid until" v={doc.validUntil} />}
                      </dl>
                    </div>
                  </div>
                ))}
              </div>
              {d.businessType === "company" && (
                <div className="mt-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold">Ministry of Commerce record</div>
                    <span className="text-xs text-slate-500">Looked up automatically</span>
                  </div>
                  {company ? (
                    <div className="mt-2 grid gap-4 text-sm md:grid-cols-2">
                      <dl className="space-y-1">
                        <KV k="Company" v={company.name} />
                        <KV k="Status" v={company.status} />
                        <KV k="Incorporated" v={company.incorporated} />
                        <KV k="TIN" v={company.taxId} />
                        <KV k="Address" v={company.address} />
                      </dl>
                      <div>
                        <div className="text-xs font-semibold uppercase text-slate-500">Directors</div>
                        <div className="mt-1">{company.directors.map((n) => <div key={n}>{tc(n)} {sameish(n, d.idDoc?.fullName) && <span className="text-xs text-emerald-700">(applicant)</span>}</div>)}</div>
                        <div className="mt-3 text-xs font-semibold uppercase text-slate-500">Shareholders</div>
                        <div className="mt-1 space-y-0.5">{company.shareholders.map((s) => <div key={s.name} className="flex justify-between gap-4"><span>{tc(s.name)}</span><span className="text-slate-500">{s.percent}%</span></div>)}</div>
                      </div>
                    </div>
                  ) : <p className="mt-2 text-sm text-rose-700">No record found for this registration number.</p>}
                </div>
              )}
            </Card>
          )}

          {d.businessType === "company" && (
            <Card title="Owners with 25% or more">
              {app.coOwners.length === 0 && <p className="text-sm text-slate-500">No co-owners invited.</p>}
              <div className="space-y-4">
                {app.coOwners.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-start gap-4 border-b border-slate-100 pb-4 last:border-0 last:pb-0">
                    <div className="w-48 text-sm">
                      <div className="font-semibold">{tc(c.name)} · {c.percent}%</div>
                      <div className="text-xs text-slate-500">{c.phone.replace("+855", "0")}</div>
                      <div className={`mt-1 text-xs font-semibold ${c.status === "completed" ? "text-emerald-700" : "text-amber-700"}`}>{c.status === "completed" ? `Verified ${fmt(c.completedAt)}` : `Invited ${timeAgo(c.invitedAt)}, not done yet`}</div>
                      {c.idData && <div className="mt-1 text-xs text-slate-600">ID: {c.idData.fullName} · {c.idData.idNumber}</div>}
                      {c.selfie && <div className="text-xs text-slate-600">Selfie {c.selfie.faceMatch.passed ? "matches their ID" : "doesn't match their ID"} · {c.selfie.liveness.passed ? "live person" : "live check failed"}</div>}
                    </div>
                    {img(c.idData?.fileId, "Co-owner ID", "h-24 w-36")}
                    {img(c.selfie?.fileId, "Co-owner selfie", "h-24 w-20")}
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card title="Shop">
            <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
              <div>
                {img(d.shop?.fileId, "Shop photo", "aspect-[4/3] w-full")}
                <dl className="mt-3 space-y-1 text-sm">
                  <KV k="Shop name" v={d.business?.shopName} />
                  <KV k="Sells" v={d.business?.category} />
                  <KV k="Monthly sales" v={d.business ? `~$${d.business.monthlyVolumeUsd.toLocaleString()}` : undefined} />
                  <KV k="Address given" v={[d.business?.address, d.business?.province].filter(Boolean).join(", ")} />
                </dl>
              </div>
              <div>
                {d.shop?.lat != null ? (
                  <>
                    <ShopMap lat={d.shop.lat} lng={d.shop.lng!} accuracy={d.shop.accuracyM} province={data.province} />
                    <p className="mt-1.5 text-xs text-slate-500">{d.shop.lat.toFixed(5)}, {d.shop.lng!.toFixed(5)} · ±{Math.round(d.shop.accuracyM ?? 0)} m · {fmt(d.shop.capturedAt)}</p>
                  </>
                ) : <div className="grid h-64 place-items-center rounded-xl bg-slate-100 text-sm text-slate-500">No location: {d.shop?.locationError ?? "not captured"}</div>}
              </div>
            </div>
          </Card>

          <Card title="Activity log">
            <ol className="relative space-y-3 border-l border-slate-200 pl-5">
              {audit.map((a) => (
                <li key={a.id} className="text-sm">
                  <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${a.actor === "System" ? "bg-brand-500" : a.actor === "Merchant" || a.actor.startsWith("Co-owner") ? "bg-slate-400" : "bg-amber-500"}`} />
                  <div><b>{a.actor}</b> · {a.action}</div>
                  {a.note && <div className="text-slate-600">{a.note}</div>}
                  <div className="text-xs text-slate-400">{fmt(a.createdAt)}</div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      {zoom && (
        <div className="fixed inset-0 z-[2000] grid cursor-zoom-out place-items-center bg-black/80 p-6" onClick={() => setZoom(null)}>
          <img src={`/api/files/${zoom}`} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
      {action && <DecisionDialog action={action} app={app} onClose={() => setAction(null)} onDone={() => { setAction(null); load(); }} />}
    </div>
  );
}

function sameish(a?: string, b?: string) {
  const n = (s?: string) => (s ?? "").toUpperCase().split(/\s+/).sort().join(" ");
  return !!a && !!b && n(a) === n(b);
}

function Check({ c }: { c: CheckResult }) {
  const s = { fail: { i: "✕", cls: "bg-rose-50 ring-rose-200", ic: "bg-rose-600" }, warn: { i: "!", cls: "bg-amber-50 ring-amber-200", ic: "bg-amber-500" }, pass: { i: "✓", cls: "bg-white ring-slate-100", ic: "bg-emerald-600" } }[c.status];
  return (
    <li className={`flex gap-3 rounded-xl p-3 ring-1 ${s.cls}`}>
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ${s.ic}`} aria-label={c.status}>{s.i}</span>
      <div className="min-w-0 text-sm">
        <div className="font-semibold text-slate-900">{c.title}</div>
        {c.detail && <div className="text-slate-600">{c.detail}</div>}
        {c.lookAt && <div className="mt-1 text-xs font-medium text-slate-700">👉 {c.lookAt}</div>}
        <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{c.group}</div>
      </div>
    </li>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}
const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{children}</div>;
const KV = ({ k, v }: { k: string; v?: string | null }) => (
  <div className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">{k}</dt><dd className="min-w-0 font-medium text-slate-900">{v || "—"}</dd></div>
);

function DecisionDialog({ action, app, onClose, onDone }: { action: "approve" | "reject" | "request_info"; app: Application; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const issues = app.checks.filter((c) => c.status !== "pass").length;
  const hasFail = app.checks.some((c) => c.status === "fail");
  const cfg = {
    approve: { title: "Approve this merchant?", btn: "Approve", variant: "success" as const, placeholder: hasFail ? "Some checks failed. Why is it OK to approve anyway? (required)" : issues ? "Why is it OK to approve? (recommended)" : "Optional note" },
    reject: { title: "Reject this application?", btn: "Reject", variant: "danger" as const, placeholder: "Reason (required, for the audit log; the merchant won't see it)" },
    request_info: { title: "Ask the merchant for more information", btn: "Send request", variant: "primary" as const, placeholder: "Message to the merchant, e.g. “Please retake the shop photo from outside, showing the sign.”" },
  }[action];
  const OPTIONS = [
    ["documents", "Business documents"], ["extra_document", "An extra document (e.g. a board letter or licence)"], ["id_scan", "ID scan"], ["selfie", "Selfie"], ["shop_photo", "Shop photo"], ["business_info", "Business details"],
  ];
  return (
    <div className="fixed inset-0 z-[2000] grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold">{cfg.title}</h3>
        <p className="mt-1 text-sm text-slate-500">{app.ref} · {app.data.business?.shopName}. This is logged with your name and the time.</p>
        {action === "request_info" && (
          <div className="mt-4 space-y-1.5">
            <div className="text-sm font-medium">What should they send again?</div>
            {OPTIONS.filter(([k]) => k !== "documents" || app.data.businessType !== "individual").map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={items.includes(k)} onChange={(e) => setItems(e.target.checked ? [...items, k] : items.filter((x) => x !== k))} />{l}
              </label>
            ))}
          </div>
        )}
        <textarea className={`${inputCls} mt-4 h-28 text-sm`} placeholder={cfg.placeholder} value={note} onChange={(e) => setNote(e.target.value)} />
        {action === "approve" && <p className="mt-2 text-xs text-slate-500">The merchant gets an SMS and their KHQR code straight away.</p>}
        {action === "reject" && <p className="mt-2 text-xs text-slate-500">The merchant gets a polite SMS. We never tell them why.</p>}
        <div className="mt-3"><ErrorNote>{err}</ErrorNote></div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" className="min-h-10 text-sm" onClick={onClose}>Cancel</Button>
          <Button variant={cfg.variant} className="min-h-10 text-sm" loading={busy} disabled={(action === "reject" || (action === "approve" && hasFail)) && !note.trim()} onClick={async () => {
            setBusy(true); setErr(undefined);
            const r = await api<{ ok: boolean }>(`/api/ops/applications/${app.id}/decision`, { action, note, items });
            setBusy(false);
            if (r.ok) onDone(); else setErr(r.error);
          }}>{cfg.btn}</Button>
        </div>
      </div>
    </div>
  );
}
