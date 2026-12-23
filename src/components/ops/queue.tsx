"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, inputCls, timeAgo, useNow } from "../ui";
import { StatusPill, TYPE_LABEL } from "./shell";

type Item = { id: string; ref: string; status: string; businessType?: string; name: string; legalName?: string; applicant?: string; province?: string; submittedAt?: string; createdAt: string; decidedAt?: string; decidedBy?: string; assignedTo?: string; fails: number; warns: number; topIssue?: string };
type Stats = { submitted: number; autoApproved: number; waiting: number; infoRequested: number; awaitingCoOwners: number; approved: number; rejected: number; inProgress: number; medianMinutes: number | null; medianReviewHours: number | null; daily: { day: string; submitted: number; auto: number }[] };

const TABS = [
  { id: "pending_review", label: "Needs review" },
  { id: "waiting", label: "Waiting on others" },
  { id: "auto_approved", label: "Auto-approved" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "all", label: "All" },
];

export function Queue() {
  useNow();
  const [tab, setTab] = useState("pending_review");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ items: Item[] }>(`/api/ops/applications?status=all&q=${encodeURIComponent(q)}`);
    if (r.error === "Sign in.") return window.location.assign("/ops/login"); // session ended
    if (r.error) return; // connection blip: keep what's on screen, the next refresh tries again
    setItems(r.items);
    const s = await api<Stats>("/api/ops/stats");
    if (!s.error) setStats(s);
  }, [q]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  const inTab = (i: Item) => tab === "all" || (tab === "waiting" ? ["info_requested", "awaiting_coowners"].includes(i.status) : i.status === tab);
  const count = (id: string) => items?.filter((i) => (id === "all" ? true : id === "waiting" ? ["info_requested", "awaiting_coowners"].includes(i.status) : i.status === id)).length ?? 0;
  const rows = (items ?? []).filter(inTab).sort((a, b) => (tab === "pending_review" ? (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "") : 0));

  return (
    <div className="space-y-6">
      <Dashboard stats={stats} />
      <section className="rounded-2xl bg-white ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 pt-3">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`-mb-px border-b-2 px-3 pb-2.5 text-sm font-semibold ${tab === t.id ? "border-brand-600 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
              {t.label} <span className={`ml-1 rounded-full px-1.5 py-0.5 text-xs ${tab === t.id ? "bg-brand-50" : "bg-slate-100"}`}>{count(t.id)}</span>
            </button>
          ))}
          <input className={`${inputCls} mb-2 ml-auto w-64 py-1.5 text-sm`} placeholder="Search name, reference, phone" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="px-4 py-2.5 font-semibold">Business</th>
                <th className="px-4 py-2.5 font-semibold">Type</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Issues</th>
                <th className="px-4 py-2.5 font-semibold">{tab === "pending_review" ? "Waiting" : "Submitted"}</th>
                <th className="px-4 py-2.5 font-semibold">Officer</th>
              </tr>
            </thead>
            <tbody>
              {items === null && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">Loading…</td></tr>}
              {items && rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">{tab === "pending_review" ? "Nothing waiting. Nice work." : "No applications here."}</td></tr>}
              {rows.map((i) => (
                <tr key={i.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/ops/a/${i.id}`} className="block">
                      <div className="font-semibold text-slate-900">{i.name}</div>
                      <div className="text-xs text-slate-500">{i.ref} · {i.applicant ?? "—"}{i.province ? ` · ${i.province}` : ""}</div>
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{TYPE_LABEL[i.businessType ?? ""] ?? "—"}</td>
                  <td className="px-4 py-3"><StatusPill status={i.status} /></td>
                  <td className="max-w-xs px-4 py-3">
                    {i.fails + i.warns === 0 ? <span className="text-emerald-700">✓ All clear</span> : (
                      <Link href={`/ops/a/${i.id}`} className="block">
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          {i.fails > 0 && <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-800">{i.fails} failed</span>}
                          {i.warns > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">{i.warns} to check</span>}
                        </span>
                        <span className="mt-1 block truncate text-xs text-slate-600" title={i.topIssue}>{i.topIssue}</span>
                      </Link>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600" title={i.submittedAt}>{timeAgo(i.submittedAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{i.decidedBy ?? (i.assignedTo ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">{i.assignedTo}</span> : <span className="text-slate-400">Unassigned</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Tile({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-3xl font-bold tracking-tight ${accent ?? "text-slate-900"}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function Dashboard({ stats }: { stats: Stats | null }) {
  if (!stats) return <div className="h-48 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />;
  const pct = stats.submitted ? Math.round((stats.autoApproved / stats.submitted) * 100) : 0;
  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <div className="grid grid-cols-2 gap-4">
        <Tile label="Applications in" value={stats.submitted} sub={`${stats.inProgress} more still filling in`} />
        <Tile label="Approved automatically" value={`${pct}%`} sub={`${stats.autoApproved} of ${stats.submitted}, no one touched them`} />
        <Tile label="Waiting for review" value={stats.waiting} sub={`${stats.infoRequested} waiting on merchant · ${stats.awaitingCoOwners} on co-owners`} accent={stats.waiting ? "text-amber-700" : undefined} />
        <Tile label="First screen to decision" value={stats.medianMinutes != null ? `${stats.medianMinutes} min` : "—"} sub={`Clean cases (median). Cases that need a person: ${stats.medianReviewHours != null ? `${stats.medianReviewHours} h` : "—"} after submitting`} />
      </div>
      <DailyChart daily={stats.daily} />
    </section>
  );
}

const C_AUTO = "#257de0";
const C_HUMAN = "#f47230";

function DailyChart({ daily }: { daily: Stats["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
    const row = daily.find((x) => x.day === d);
    return { day: d, auto: row?.auto ?? 0, human: (row?.submitted ?? 0) - (row?.auto ?? 0) };
  });
  const max = Math.max(4, ...days.map((d) => d.auto + d.human));
  const W = 560, H = 180, pad = { l: 28, r: 8, t: 10, b: 22 };
  const bw = (W - pad.l - pad.r) / days.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max];
  return (
    <div className="relative rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-sm font-semibold text-slate-900">Applications per day, last 14 days</div>
        <div className="flex gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_AUTO }} />Approved automatically</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_HUMAN }} />Needed a person</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Stacked bars of applications per day">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#c2c2c2" : "#e7e7e7"} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#64748b">{t}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = pad.l + i * bw + bw * 0.2;
          const w = bw * 0.6;
          const autoTop = y(d.auto);
          const humanTop = y(d.auto + d.human);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill={hover === i ? "#f1f5f9" : "transparent"} />
              {d.auto > 0 && <rect x={x} y={autoTop} width={w} height={y(0) - autoTop} fill={C_AUTO} rx={d.human ? 0 : 3} />}
              {d.human > 0 && <rect x={x} y={humanTop} width={w} height={Math.max(0, autoTop - humanTop - (d.auto ? 2 : 0))} fill={C_HUMAN} rx={3} />}
              {(i % 2 === 1 || i === 13) && <text x={pad.l + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="#64748b">{i === 13 ? "Today" : new Date(d.day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-12 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg" style={{ left: `${Math.min(75, ((hover + 0.5) / 14) * 100)}%` }}>
          <div className="font-semibold">{new Date(days[hover].day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</div>
          <div>Approved automatically: {days[hover].auto}</div>
          <div>Needed a person: {days[hover].human}</div>
        </div>
      )}
    </div>
  );
}
