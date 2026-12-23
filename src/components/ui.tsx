"use client";
import { BANK } from "@/lib/brand";
import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from "react";

export function Logo({ light = false, small = false }: { light?: boolean; small?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className={`grid place-items-center rounded-xl ${small ? "h-7 w-7" : "h-9 w-9"} ${light ? "bg-white/15" : "bg-brand-700"}`}>
        <svg viewBox="0 0 24 24" className={small ? "h-4 w-4" : "h-5 w-5"} fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10 12 4l9 6" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" /><path d="M3 20h18" />
        </svg>
      </div>
      <span className={`font-semibold tracking-tight ${small ? "text-sm" : ""} ${light ? "text-white" : "text-brand-900"}`}>{BANK}</span>
    </div>
  );
}

export function Button({ variant = "primary", loading, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "success"; loading?: boolean }) {
  const styles = {
    primary: "bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 disabled:bg-brand-200",
    secondary: "bg-white text-brand-800 ring-1 ring-slate-200 hover:bg-slate-50 disabled:text-slate-400",
    ghost: "text-brand-700 hover:bg-brand-50 disabled:text-slate-400",
    danger: "bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-200",
    success: "bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-200",
  }[variant];
  return (
    <button {...rest} disabled={rest.disabled || loading} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold transition ${styles} ${className}`}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100";

export function ErrorNote({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{children}</div>;
}

export function timeAgo(iso?: string) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function useNow(intervalMs = 30000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
}

export async function api<T = unknown>(url: string, body?: unknown): Promise<T & { error?: string }> {
  let res: Response;
  try {
    res = await fetch(url, body === undefined ? { cache: "no-store" } : body instanceof FormData ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return { error: "No connection. Check your internet and try again." } as T & { error?: string };
  }
  try {
    return await res.json();
  } catch {
    return { error: `Something went wrong (${res.status}). Please try again.` } as T & { error?: string };
  }
}
