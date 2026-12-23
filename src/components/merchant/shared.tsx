"use client";
import type { MerchantView } from "@/lib/http";
import { PROVINCES } from "@/lib/services/geo";
import type { Sample } from "../capture";

export type View = MerchantView;
export type SetView = (v: View) => void;

export const STEP_TITLES: Record<string, string> = {
  business_type: "Business type",
  documents: "Business documents",
  confirm_documents: "Check details",
  business_info: "About your business",
  id_scan: "Scan your ID",
  selfie: "Selfie",
  co_owners: "Co-owners",
  shop_photo: "Shop photo",
  review: "Review",
};

export const PROVINCE_NAMES = PROVINCES.map((p) => p.name);

export const CATEGORIES = [
  "Food & drinks", "Grocery & mini-mart", "Clothing & accessories", "Beauty & salon", "Phone & electronics",
  "Hardware & building", "Pharmacy", "Transport", "Services", "Money exchange", "Other",
];

export const VOLUMES = [
  { label: "Under $500", value: 300 },
  { label: "$500 – $2,000", value: 1200 },
  { label: "$2,000 – $10,000", value: 6000 },
  { label: "$10,000 – $50,000", value: 25000 },
  { label: "Over $50,000", value: 80000 },
];

export const ID_SAMPLES: Sample[] = [
  { label: "Chan Sophea", file: "id-chan-sophea.png" },
  { label: "Keo Vannak", file: "id-keo-vannak.png" },
  { label: "Lim Sreymom", file: "id-lim-sreymom.png" },
  { label: "Phan Rithy (passport)", file: "passport-phan-rithy.png" },
  { label: "Sok Dara", file: "id-sok-dara.png", note: "edited" },
  { label: "Nguon Bopha", file: "id-nguon-bopha.png", note: "watchlist" },
];

export const DOC_SAMPLES: Record<string, Sample[]> = {
  moc_certificate: [
    { label: "Angkor Fresh Mart", file: "moc-angkor-fresh-mart.png" },
    { label: "Mekong Trading", file: "moc-mekong-trading.png" },
    { label: "Golden Lotus", file: "moc-golden-lotus.png", note: "struck off" },
  ],
  patent_certificate: [
    { label: "Angkor Fresh Mart", file: "patent-angkor-fresh-mart.png" },
    { label: "Mekong Trading", file: "patent-mekong-trading.png" },
    { label: "Golden Lotus", file: "patent-golden-lotus.png" },
    { label: "Kampot Pepper Café", file: "patent-kampot-pepper-cafe.png" },
    { label: "Glow Beauty Salon", file: "patent-glow-beauty-salon.png", note: "expired" },
    { label: "Phone Fix Plus", file: "patent-phone-fix-plus.png", note: "edited" },
  ],
};

export const SELFIE_SAMPLES: Sample[] = [{ label: "Sample selfie", file: "selfie-sample.jpg" }];
export const SHOP_SAMPLES: Sample[] = [{ label: "Sample shop photo", file: "shop-sample.jpg" }];

export const LOCATION_PRESETS: Record<string, { label: string; lat: number; lng: number } | null> = {
  real: null,
  pp: { label: "Phnom Penh (Toul Kork)", lat: 11.5712, lng: 104.8975 },
  sr: { label: "Siem Reap (Old Market)", lat: 13.3546, lng: 103.8559 },
  kampot: { label: "Kampot town", lat: 10.6104, lng: 104.1815 },
  bkk: { label: "Bangkok, Thailand", lat: 13.7563, lng: 100.5018 },
};

export function titleCase(s?: string) {
  return (s ?? "")
    .toLowerCase()
    .replace(/(^|[^a-z'’\u00c0-\u024f])([a-z])/g, (_, a, b) => a + b.toUpperCase())
    .replace(/Co\., Ltd\.?/i, "Co., Ltd.");
}

export function StepHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-5">
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-slate-900">{title}</h1>
      {sub && <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{sub}</p>}
    </div>
  );
}

export function FileThumb({ id, alt, className = "" }: { id: string; alt: string; className?: string }) {
  return <img src={`/api/files/${id}`} alt={alt} className={`rounded-2xl bg-slate-100 object-cover ${className}`} />;
}

export function Row({ k, v }: { k: string; v?: string | number | null }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <span className="text-sm text-slate-500">{k}</span>
      <span className="text-right text-sm font-semibold text-slate-900">{v || "—"}</span>
    </div>
  );
}
