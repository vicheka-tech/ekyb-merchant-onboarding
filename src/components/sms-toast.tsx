"use client";
import { useEffect, useRef, useState } from "react";

type Msg = { id: number; body: string; createdAt: string };

/**
 * Simulated SMS arriving on the phone. Real build: a gateway sends real SMS and this goes away.
 * Polls the pretend outbox for the given number and shows new messages like a phone notification.
 */
export function SmsToast({ phone, onCode }: { phone?: string; onCode?: (code: string) => void }) {
  const [msg, setMsg] = useState<Msg | null>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!phone) return;
    let alive = true;
    last.current = null;
    const tick = async () => {
      const r = await fetch(`/api/sms?phone=${encodeURIComponent(phone)}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      const top: Msg | undefined = r?.messages?.[0];
      if (!alive || !top) return;
      if (last.current === null) {
        last.current = top.id;
        if (Date.now() - new Date(top.createdAt).getTime() < 15000) setMsg(top);
        return;
      }
      if (top.id > last.current) { last.current = top.id; setMsg(top); }
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => { alive = false; clearInterval(t); };
  }, [phone]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 9000);
    return () => clearTimeout(t);
  }, [msg]);

  if (!msg) return null;
  const code = msg.body.match(/^(\d{6})\b/)?.[1];
  return (
    <div className="fixed inset-x-0 top-2 z-50 mx-auto w-[min(96%,26rem)] animate-slide-down">
      <div className="rounded-2xl bg-white/95 p-3 shadow-2xl ring-1 ring-black/5 backdrop-blur">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2z" /></svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-800">Messages · simulated SMS</span>
              <button onClick={() => setMsg(null)} aria-label="Dismiss" className="px-1">✕</button>
            </div>
            <p className="mt-0.5 break-words text-sm text-slate-800">{msg.body}</p>
            {code && onCode && (
              <button onClick={() => { onCode(code); setMsg(null); }} className="mt-2 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                Fill in code {code}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
