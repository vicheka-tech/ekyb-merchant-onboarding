import { io } from "next/cache";
import { headers } from "next/headers";
import type { Application } from "./types";
import { companyOnCertificate, sameName } from "./services/registry";
import { stepsFor } from "./apps";

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const bad = (error: string, status = 400) => Response.json({ error }, { status });

/** Mark a handler as request-time only (never prerendered). */
export async function dynamicRequest() {
  await io();
}

export async function origin() {
  const h = await headers();
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || /^\d/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

/** Where the list of co-owners comes from: the MOC registry, or (no record there) the applicant. */
export function ownersSource(app: Application): "registry" | "declared" | null {
  if (app.data.businessType !== "company") return null;
  const moc = app.data.documents?.find((d) => d.kind === "moc_certificate");
  return companyOnCertificate(moc) ? "registry" : "declared";
}

export function requiredCoOwners(app: Application) {
  const src = ownersSource(app);
  if (!src) return [];
  if (src === "declared") return (app.data.declaredOwners ?? []).map((o) => ({ name: o.name, percent: o.percent }));
  const moc = app.data.documents?.find((d) => d.kind === "moc_certificate");
  return companyOnCertificate(moc)!.shareholders
    .filter((s) => s.percent >= 25 && !sameName(s.name, app.data.idDoc?.fullName))
    .map((s) => ({ name: s.name, percent: s.percent }));
}

/** What the merchant is allowed to see. Never includes check results. */
export function merchantView(app: Application) {
  const d = app.data;
  const strip = <T extends { tamperSignals?: unknown; confidence?: unknown; templateMatch?: unknown }>(x?: T) => {
    if (!x) return x;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { tamperSignals, confidence, templateMatch, ...rest } = x;
    return { ...rest, manual: templateMatch === false && !(rest as { readFrom?: string }).readFrom };
  };
  return {
    ref: app.ref,
    phone: app.phone,
    status: app.status,
    step: app.step,
    steps: stepsFor(d.businessType),
    businessType: d.businessType,
    documents: (d.documents ?? []).map(strip),
    documentsConfirmed: !!d.documentsConfirmed,
    business: d.business,
    idDoc: strip(d.idDoc),
    selfie: d.selfie ? { fileId: d.selfie.fileId } : undefined,
    shop: d.shop,
    // The link is safe to show: whoever opens it still needs the code texted to the co-owner's phone
    coOwners: app.coOwners.filter((c) => requiredCoOwners(app).some((r) => r.name === c.name)).map((c) => ({ name: c.name, percent: c.percent, phone: c.phone, status: c.status, token: c.token })),
    requiredCoOwners: requiredCoOwners(app),
    ownersSource: ownersSource(app),
    noOtherOwners: !!d.noOtherOwners,
    extraDocs: d.extraDocs ?? [],
    infoRequest: app.status === "info_requested" ? d.infoRequest && { items: d.infoRequest.items, note: d.infoRequest.note, done: d.infoRequest.done ?? [] } : undefined,
    khqr: app.khqr,
    merchantId: app.merchantId,
    submittedAt: app.submittedAt,
    demo: d.demo ?? {},
  };
}
export type MerchantView = ReturnType<typeof merchantView>;
