"use client";
import { useMemo, useState } from "react";
import { COUNTRIES, flag, type Country } from "@/lib/countries";
import { inputCls } from "./ui";

/** Flag + dial code button. Tapping it opens a searchable list (by name or code). */
export function CountryPicker({ value, onChange }: { value: Country; onChange: (c: Country) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^\+/, "");
    if (!s) return COUNTRIES;
    return COUNTRIES.filter((c) => c.name.toLowerCase().includes(s) || c.dial.startsWith(s) || c.iso.toLowerCase() === s);
  }, [q]);

  return (
    <>
      <button
        type="button"
        onClick={() => { setQ(""); setOpen(true); }}
        aria-label={`Country code: ${value.name} +${value.dial}. Tap to change.`}
        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-700 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
      >
        <span className="text-xl leading-none">{flag(value.iso)}</span>
        <span>+{value.dial}</span>
        <span className="text-xs text-slate-400">▼</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <h2 className="mb-3 text-lg font-bold">Choose your country</h2>
            <input autoFocus className={inputCls} placeholder="Search country or code, e.g. Thailand or +66" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="mt-3 flex-1 overflow-y-auto">
              {list.map((c) => (
                <li key={c.iso}>
                  <button
                    type="button"
                    onClick={() => { onChange(c); setOpen(false); }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50 ${c.iso === value.iso ? "bg-brand-50" : ""}`}
                  >
                    <span className="text-2xl leading-none">{flag(c.iso)}</span>
                    <span className="flex-1 text-[15px] text-slate-900">{c.name}</span>
                    <span className="text-sm text-slate-500">+{c.dial}</span>
                  </button>
                </li>
              ))}
              {!list.length && <li className="px-3 py-6 text-center text-sm text-slate-500">No country found</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}