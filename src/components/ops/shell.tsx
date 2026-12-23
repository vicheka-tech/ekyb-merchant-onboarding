"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo, Spinner, api } from "../ui";

type Officer = { username: string; name: string; role: string };
const Ctx = createContext<Officer | null>(null);
export const useOfficer = () => useContext(Ctx);

export function OpsShell({ children }: { children: ReactNode }) {
  const [officer, setOfficer] = useState<Officer | null | undefined>(undefined);
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    api<{ officer?: Officer }>("/api/ops/me").then((r) => {
      if (!r.officer) router.replace(`/ops/login?next=${encodeURIComponent(path)}`);
      setOfficer(r.officer ?? null);
    });
  }, [router, path]);
  if (!officer) return <div className="grid min-h-dvh place-items-center"><Spinner className="h-8 w-8 text-brand-700" /></div>;
  return (
    <Ctx.Provider value={officer}>
      <div className="min-h-dvh bg-slate-50">
        <header className="sticky top-0 z-[1000] border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
            <Link href="/ops"><Logo small /></Link>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Merchant onboarding · Ops</span>
            <nav className="flex gap-1 text-sm">
              <Link href="/ops" className={`rounded-lg px-3 py-1.5 font-medium ${path === "/ops" ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100"}`}>Applications</Link>
              <Link href="/dev/sms" target="_blank" className="rounded-lg px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-100">SMS outbox</Link>
            </nav>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <div className="text-right leading-tight">
                <div className="font-semibold text-slate-900">{officer.name}</div>
                <div className="text-xs text-slate-500">{officer.role}</div>
              </div>
              <button onClick={async () => { await api("/api/ops/logout", {}); router.replace("/ops/login"); }} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">Sign out</button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
      </div>
    </Ctx.Provider>
  );
}

export const STATUS: Record<string, { label: string; cls: string }> = {
  pending_review: { label: "Needs review", cls: "bg-amber-100 text-amber-900" },
  awaiting_coowners: { label: "Waiting on co-owners", cls: "bg-sky-100 text-sky-900" },
  info_requested: { label: "Waiting on merchant", cls: "bg-violet-100 text-violet-900" },
  auto_approved: { label: "Auto-approved", cls: "bg-emerald-100 text-emerald-900" },
  approved: { label: "Approved", cls: "bg-emerald-100 text-emerald-900" },
  rejected: { label: "Rejected", cls: "bg-rose-100 text-rose-900" },
  draft: { label: "In progress", cls: "bg-slate-100 text-slate-700" },
};

export function StatusPill({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS.draft;
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

export const TYPE_LABEL: Record<string, string> = { individual: "Individual seller", registered_shop: "Registered shop", company: "Company" };
