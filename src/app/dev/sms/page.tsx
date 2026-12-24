"use client";
import { useEffect, useState } from "react";
import { Logo, timeAgo, useNow } from "@/components/ui";

type Msg = { id: number; phone: string; body: string; createdAt: string };

function linkify(s: string) {
  return s.split(/(https?:\/\/\S+)/g).map((p, i) => (p.startsWith("http") ? <a key={i} href={p} target="_blank" className="break-all font-medium text-brand-700 underline">{p}</a> : p));
}

export default function SmsOutbox() {
  useNow(10000);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const load = () => fetch("/api/sms", { cache: "no-store" }).then((r) => r.json()).then((r) => { setMsgs(r.messages ?? []); setError(r.error ?? ""); }).catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="mx-auto max-w-2xl p-6">
      <Logo />
      <h1 className="mt-6 text-2xl font-bold">SMS outbox (simulated)</h1>
      <p className="text-sm text-slate-500">Every text the system would send. Use it to open co-owner links on another phone, or to find a sign-in code.</p>
      <ul className="mt-6 space-y-3">
        {msgs.map((m) => (
          <li key={m.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="flex justify-between text-xs text-slate-500"><span className="font-semibold text-slate-700">To {m.phone.replace("+855", "0")}</span><span>{timeAgo(m.createdAt)}</span></div>
            <p className="mt-1 text-sm">{linkify(m.body)}</p>
          </li>
        ))}
        {!msgs.length && <li className="text-slate-400">{error || "No messages yet."}</li>}
      </ul>
    </div>
  );
}
