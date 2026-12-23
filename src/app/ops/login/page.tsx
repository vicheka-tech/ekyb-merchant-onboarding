"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ErrorNote, Field, Logo, api, inputCls } from "@/components/ui";

export default function OpsLogin() {
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const router = useRouter();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(undefined);
    const r = await api<{ ok: boolean }>("/api/ops/login", { username: u, password: p });
    setBusy(false);
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    if (r.ok) router.replace(/^\/ops(\/|$)/.test(next) ? next : "/ops"); else setErr(r.error);
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-100 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <Logo />
        <div>
          <h1 className="text-xl font-bold">Ops console</h1>
          <p className="text-sm text-slate-500">Merchant onboarding review</p>
        </div>
        <Field label="Username"><input className={inputCls} value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" /></Field>
        <Field label="Password"><input className={inputCls} type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></Field>
        <ErrorNote>{err}</ErrorNote>
        <Button className="w-full" loading={busy}>Sign in</Button>
      </form>
    </div>
  );
}
