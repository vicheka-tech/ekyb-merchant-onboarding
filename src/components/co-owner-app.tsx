"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button, ErrorNote, Logo, Spinner, api, inputCls } from "./ui";
import { SmsToast } from "./sms-toast";
import { IdScanStep, SelfieStep } from "./merchant/steps";
import { titleCase } from "./merchant/shared";

type Info = { name: string; percent: number; status: string; business?: string; fromRegistry?: boolean; applicant?: string; idDone: boolean; idName?: string; selfieDone: boolean; verified: boolean; maskedPhone: string; phone?: string; error?: string };

export default function CoOwnerApp() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<Info | null>(null);
  const [stage, setStage] = useState<"intro" | "code" | "id" | "selfie" | "confirm" | "done">("intro");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (retry <= 0) return;
    const t = setTimeout(() => setRetry(retry - 1), 1000);
    return () => clearTimeout(t);
  }, [retry]);

  const load = useCallback(async () => {
    const r = await api<Info>(`/api/co/${token}`);
    setInfo(r);
    if (r.status === "completed") setStage("done");
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const uploadFn = async (kind: string, file: File | null, extra: Record<string, string | Blob | Blob[]> = {}) => {
    const fd = new FormData();
    fd.set("kind", kind);
    if (file) fd.set("file", file);
    for (const [k, v] of Object.entries(extra)) { if (Array.isArray(v)) v.forEach((b) => fd.append(k, b)); else fd.set(k, v); }
    return api<{ ok: boolean; readError?: string; fileId?: string; code?: string }>(`/api/co/${token}/upload`, fd);
  };

  const resume = (i: Info) => setStage(i.idDone ? (i.selfieDone ? "confirm" : "selfie") : "id");
  const start = async () => {
    if (info?.verified) return resume(info);
    setBusy(true); setErr(undefined);
    const r = await api<{ ok: boolean; retryIn: number }>(`/api/co/${token}/otp`, {});
    setBusy(false);
    if (r.ok) { setStage("code"); setRetry(r.retryIn); } else setErr(r.error);
  };
  const verify = async (c: string) => {
    setBusy(true); setErr(undefined);
    const r = await api<{ ok: boolean }>(`/api/co/${token}/verify`, { code: c });
    setBusy(false);
    if (r.ok && info) resume(info); else { setErr(r.error); setCode(""); }
  };

  if (!info) return <div className="grid min-h-dvh place-items-center"><Spinner className="h-8 w-8 text-brand-700" /></div>;
  if (info.error) return <div className="mx-auto max-w-md p-8 text-center"><Logo /><p className="mt-10 text-slate-700">{info.error}</p></div>;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-8 pt-4">
      <div className="mb-6 flex items-center justify-between"><Logo small />{stage !== "intro" && stage !== "done" && <span className="text-xs text-slate-500">Co-owner check</span>}</div>
      <SmsToast phone={info.phone} onCode={(c) => setCode(c)} />
      {stage === "code" && (
        <div className="flex flex-1 flex-col">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">Enter the code we texted you</h1>
          <p className="mt-2 text-slate-600">We sent it to {info.maskedPhone}, the number {titleCase(info.applicant)} gave for you. This makes sure it&apos;s really you on your own phone.</p>
          <input autoFocus className={`${inputCls} mt-6 text-center font-mono text-2xl tracking-[0.5em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); }} />
          <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
          <div className="mt-4 text-center text-sm">
            {retry > 0 ? <span className="text-slate-500">Send a new code in {retry}s</span> : <button className="font-semibold text-brand-700" onClick={start}>Send a new code</button>}
          </div>
          <Button className="mt-auto w-full" loading={busy} disabled={code.length !== 6} onClick={() => verify(code)}>Continue</Button>
        </div>
      )}
      {stage === "intro" && (
        <div className="flex flex-1 flex-col">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">Hi {titleCase(info.name)}, please confirm it&apos;s you</h1>
          <p className="mt-3 text-[15px] text-slate-600">
            <b>{titleCase(info.applicant)}</b> is opening a merchant account for <b>{titleCase(info.business)}</b>. {info.fromRegistry ? "The Ministry of Commerce lists you as owning" : "They told us you own"} <b>{info.percent}%</b>, so we need you to confirm your identity.
          </p>
          <ol className="mt-6 space-y-3">
            {["Confirm your phone with a code", "Scan your ID card or passport", "Take a quick selfie"].map((t, i) => (
              <li key={t} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{i + 1}</span>{t}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-slate-500">It takes about 2 minutes. Didn&apos;t expect this? Don&apos;t continue, and call us on 023 999 999.</p>
          <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
          <Button className="mt-auto w-full" loading={busy} onClick={start}>Start</Button>
        </div>
      )}
      {stage === "id" && <IdScanStep uploadFn={uploadFn as never} onDone={() => { load(); setStage("selfie"); }} />}
      {stage === "selfie" && <SelfieStep uploadFn={uploadFn as never} firstName={titleCase(info.name)} onDone={() => { load(); setStage("confirm"); }} />}
      {stage === "confirm" && (
        <div className="flex flex-1 flex-col">
          <h1 className="text-[26px] font-bold tracking-tight">All set to send</h1>
          <p className="mt-2 text-slate-600">We&apos;ll share your verification with {titleCase(info.business)}&apos;s application at the bank.</p>
          <div className="mt-6 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200">
            <div className="flex justify-between py-1"><span className="text-slate-500">ID</span><span className="font-semibold">{titleCase(info.idName)} ✓</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-500">Selfie</span><span className="font-semibold">Taken ✓</span></div>
          </div>
          <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>
          <div className="mt-auto space-y-2 pt-6">
            <Button className="w-full" loading={busy} onClick={async () => {
              setBusy(true);
              const r = await api<{ ok: boolean }>(`/api/co/${token}/complete`, {});
              setBusy(false);
              if (r.ok) setStage("done"); else setErr(r.error);
            }}>Confirm</Button>
            <Button variant="secondary" className="w-full" onClick={() => setStage("id")}>Redo my ID</Button>
          </div>
        </div>
      )}
      {stage === "done" && (
        <div className="mt-12 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-3xl text-emerald-600 animate-pop">✓</div>
          <h1 className="mt-4 text-[26px] font-bold tracking-tight">Thank you!</h1>
          <p className="mt-2 text-slate-600">You&apos;re verified. {titleCase(info.applicant)} will hear from us once the application is complete. You can close this page.</p>
        </div>
      )}
    </div>
  );
}
