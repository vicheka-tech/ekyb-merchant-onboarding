/**
 * Rules engine. Produces a plain-language list of what passed, what needs a look, and what failed.
 * No scores are shown to ops: each check says what happened and what to look at.
 */
import { db } from "./db";
import { companyOnCertificate, lookupCompany, sameName } from "./services/registry";
import { screenName } from "./services/screening";
import { PROVINCES, distanceKm, inCambodia } from "./services/geo";
import type { Application, CheckResult, DocExtraction } from "./types";

const VOLUME_LIMITS = { individual: 10_000, registered_shop: 50_000, company: 250_000 } as const;
const REGULATED_CATEGORIES = ["Money exchange", "Pharmacy"];

export function runChecks(app: Application): CheckResult[] {
  const c: CheckResult[] = [];
  const d = app.data;
  const type = d.businessType;
  const id = d.idDoc;
  const today = new Date().toISOString().slice(0, 10);

  c.push({ key: "phone", group: "Identity", status: "pass", title: "Phone number confirmed by SMS code" });

  // Every co-owner with 25% or more must verify on their own phone
  const coOwnerChecks = (owners: { name: string; percent: number }[], declared: boolean) => {
    const by = declared ? " (entered by the applicant)" : "";
    for (const sh of owners) {
      const co = app.coOwners.find((x) => sameName(x.name, sh.name));
      if (!co) c.push({ key: `co_${sh.name}`, group: "Owners", status: "fail", title: `${sh.name} (${sh.percent}%)${by} wasn't invited to verify`, lookAt: "Everyone with 25% or more must verify." });
      else if (co.status !== "completed") c.push({ key: `co_${sh.name}`, group: "Owners", status: "warn", title: `${sh.name} (${sh.percent}%)${by} hasn't finished verifying yet` });
      else {
        const ok = co.idData && sameName(co.idData.fullName, sh.name) && !co.idData.tamperSignals.length && co.selfie?.liveness.passed && co.selfie?.faceMatch.passed;
        if (ok) c.push({ key: `co_${sh.name}`, group: "Owners", status: declared ? "warn" : "pass", title: `Co-owner ${sh.name} (${sh.percent}%)${by} verified their ID and selfie`, ...(declared ? { lookAt: "Not in the registry: confirm this person really is a shareholder." } : {}) });
        else c.push({ key: `co_${sh.name}`, group: "Owners", status: "fail", title: `Co-owner ${sh.name}'s verification didn't check out`, detail: co.idData && !sameName(co.idData.fullName, sh.name) ? `The ID they scanned belongs to ${co.idData.fullName}.` : "Their ID or selfie check failed.", lookAt: "Open the co-owner's ID and selfie." });
      }
    }
  };

  // ---------- Identity ----------
  if (!id) {
    c.push({ key: "id_present", group: "Identity", status: "fail", title: "No ID document was scanned" });
  } else {
    if (id.readFrom === "mrz") {
      c.push({ key: "id_read", group: "Identity", status: "pass", title: `${id.idType === "passport" ? "Passport" : "Khmer ID"} read from its machine-readable lines`, detail: `${id.fullName} · ${id.idNumber}. Check digits match.`, lookAt: "No template or tamper check on real cards yet: glance at the ID photo." });
    } else if (!id.templateMatch) {
      c.push({ key: "id_read", group: "Identity", status: "warn", title: "We couldn't read the ID automatically", detail: "The applicant typed the ID details by hand.", lookAt: "Compare the typed details with the ID photo." });
    } else {
      c.push({ key: "id_read", group: "Identity", status: "pass", title: `${id.idType === "passport" ? "Passport" : "Khmer ID"} read automatically`, detail: `${id.fullName} · ${id.idNumber}` });
    }
    if (d.idChangedFrom) {
      c.push({ key: "id_changed", group: "Identity", status: "fail", title: "The new ID belongs to a different person", detail: `First ID: ${d.idChangedFrom}. New ID: ${id.fullName}.`, lookAt: "Someone may be trying to swap identities. Check before approving." });
    }
    if (id.tamperSignals.length) {
      c.push({ key: "id_tamper", group: "Identity", status: "fail", title: "The ID looks edited", detail: id.tamperSignals.join(" "), lookAt: "Zoom into the ID photo and its edges." });
    } else if (id.templateMatch) {
      c.push({ key: "id_tamper", group: "Identity", status: "pass", title: "No signs of editing on the ID" });
    }
    if (id.expiry && id.expiry < today) {
      c.push({ key: "id_expiry", group: "Identity", status: "fail", title: "The ID has expired", detail: `Expired on ${id.expiry}.` });
    } else if (id.expiry) {
      c.push({ key: "id_expiry", group: "Identity", status: "pass", title: "ID is in date", detail: `Valid until ${id.expiry}.` });
    }
    if (id.dob) {
      const age = (Date.now() - new Date(id.dob).getTime()) / (365.25 * 864e5);
      if (age < 18) c.push({ key: "age", group: "Identity", status: "fail", title: "The applicant is under 18" });
    }
    const dup = id.idNumber
      ? (db().prepare("SELECT ref, phone FROM applications WHERE id != ? AND json_extract(data, '$.idDoc.idNumber') = ? AND phone != ? AND status != 'draft'").all(app.id, id.idNumber, app.phone) as { ref: string; phone: string }[])
      : [];
    if (dup.length) {
      c.push({ key: "id_duplicate", group: "Identity", status: "warn", title: "This ID number was used on another application with a different phone", detail: `Also on ${dup.map((x) => x.ref).join(", ")}.`, lookAt: "Check whether it's the same person applying twice." });
    }
  }

  const s = d.selfie;
  if (!s) {
    c.push({ key: "selfie", group: "Identity", status: "fail", title: "No selfie was taken" });
  } else {
    if (!s.liveness.passed) {
      c.push({ key: "liveness", group: "Identity", status: "fail", title: "The selfie may not be a live person", detail: s.liveness.detail, lookAt: "Look at the selfie frames for a photo of a photo or a screen." });
    } else if (s.liveness.method === "passive") {
      c.push({ key: "liveness", group: "Identity", status: "warn", title: "Selfie was uploaded, not taken live", detail: s.liveness.detail, lookAt: "Check the selfie looks like a fresh photo of a real person." });
    } else {
      c.push({ key: "liveness", group: "Identity", status: "pass", title: "Live person confirmed", detail: s.liveness.detail });
    }
    if (!s.faceMatch.passed) {
      c.push({ key: "face_match", group: "Identity", status: "fail", title: "The selfie doesn't look like the ID photo", lookAt: "Compare the selfie with the ID photo side by side." });
    } else {
      c.push({ key: "face_match", group: "Identity", status: "pass", title: "Selfie matches the ID photo" });
    }
  }

  // ---------- Business ----------
  const docs = d.documents ?? [];
  const moc = docs.find((x) => x.kind === "moc_certificate");
  const patent = docs.find((x) => x.kind === "patent_certificate");
  const docCheck = (doc: DocExtraction, label: string) => {
    if (doc.readFrom === "ocr") {
      c.push({ key: `${doc.kind}_read`, group: "Business", status: "warn", title: `Details were read from the ${label}, but it wasn't checked for editing`, detail: [doc.businessName, doc.registrationNumber, doc.taxId].filter(Boolean).join(" · "), lookAt: `Compare the details with the ${label} photo.` });
    } else if (!doc.templateMatch) {
      c.push({ key: `${doc.kind}_read`, group: "Business", status: "warn", title: `We couldn't read the ${label} automatically`, detail: "The applicant typed the details by hand.", lookAt: `Compare the typed details with the ${label} photo.` });
    } else {
      c.push({ key: `${doc.kind}_read`, group: "Business", status: "pass", title: `${cap(label)} read automatically`, detail: [doc.businessName, doc.registrationNumber, doc.taxId].filter(Boolean).join(" · ") });
    }
    if (doc.tamperSignals.length) {
      c.push({ key: `${doc.kind}_tamper`, group: "Business", status: "fail", title: `The ${label} looks edited`, detail: doc.tamperSignals.join(" "), lookAt: `Zoom into the ${label}.` });
    } else if (doc.templateMatch) {
      c.push({ key: `${doc.kind}_tamper`, group: "Business", status: "pass", title: `No signs of editing on the ${label}` });
    }
    if (doc.validUntil && doc.validUntil < today) {
      c.push({ key: `${doc.kind}_expiry`, group: "Business", status: "fail", title: `The ${label} has expired`, detail: `It was valid until ${doc.validUntil}.`, lookAt: "Ask the merchant for this year's certificate." });
    }
  };

  // The number isn't in the registry, or it's there under another company's name
  const mocNotFound = (doc: DocExtraction) => {
    const other = lookupCompany(doc.registrationNumber);
    if (other) c.push({ key: "moc_lookup", group: "Business", status: "fail", title: "The registration number belongs to a different company at the Ministry of Commerce", detail: `Certificate: ${doc.businessName ?? "no name"} · Registry: ${other.name} (${other.registrationNumber})`, lookAt: "Check the name and number on the certificate photo." });
    else c.push({ key: "moc_lookup", group: "Business", status: "fail", title: "The registration number wasn't found at the Ministry of Commerce", detail: `Number given: ${doc.registrationNumber ?? "none"}.`, lookAt: "Check the number on the certificate photo." });
  };

  if (type === "registered_shop") {
    const doc = patent ?? moc;
    if (!doc) c.push({ key: "docs", group: "Business", status: "fail", title: "No business document uploaded" });
    else {
      docCheck(doc, doc.kind === "patent_certificate" ? "patent certificate" : "MOC certificate");
      const reg = doc.kind === "moc_certificate" ? companyOnCertificate(doc) : null;
      if (doc.kind === "moc_certificate") {
        if (!reg) mocNotFound(doc);
        else if (reg.status !== "Active") c.push({ key: "moc_status", group: "Business", status: "fail", title: `The business is "${reg.status.toLowerCase()}" at the Ministry of Commerce` });
        else {
          c.push({ key: "moc_status", group: "Business", status: "pass", title: "Business is active at the Ministry of Commerce" });
        }
      }
      const owners = doc.owner ? [doc.owner] : reg ? [...reg.directors, ...reg.shareholders.map((x) => x.name)] : [];
      if (owners.length && id?.fullName) {
        if (owners.some((o) => sameName(o, id.fullName))) c.push({ key: "owner_match", group: "Owners", status: "pass", title: "The applicant is the owner named on the business papers" });
        else c.push({ key: "owner_match", group: "Owners", status: "fail", title: "The applicant isn't the owner named on the business papers", detail: `Papers say ${owners.join(", ")}; ID says ${id.fullName}.`, lookAt: "Check whether the applicant is allowed to act for this business." });
      }
    }
  }

  if (type === "company") {
    if (!moc) c.push({ key: "moc_doc", group: "Business", status: "fail", title: "No MOC certificate of incorporation uploaded" });
    else docCheck(moc, "MOC certificate");
    if (!patent) c.push({ key: "patent_doc", group: "Business", status: "fail", title: "No patent tax certificate uploaded" });
    else docCheck(patent, "patent certificate");

    if (moc && patent && moc.businessName && patent.businessName && !sameName(moc.businessName, patent.businessName)) {
      c.push({ key: "doc_consistency", group: "Business", status: "fail", title: "The two certificates name different businesses", detail: `MOC: ${moc.businessName}. Patent: ${patent.businessName}.` });
    }
    const company = companyOnCertificate(moc);
    if (moc && !company) {
      mocNotFound(moc);
      // No registry record, so the applicant told us who the co-owners are
      const declared = d.declaredOwners ?? [];
      if (declared.length) {
        c.push({ key: "owners_declared", group: "Owners", status: "warn", title: "Co-owners were entered by the applicant, not confirmed by the registry", detail: declared.map((o) => `${o.name} (${o.percent}%)`).join(", ") + ".", lookAt: "Check the shareholder list against the company's own papers." });
        coOwnerChecks(declared, true);
      } else if (d.noOtherOwners) {
        c.push({ key: "owners_declared", group: "Owners", status: "warn", title: "Applicant says nobody else owns 25% or more", detail: "The Ministry of Commerce registry has no record to confirm this.", lookAt: "Ask for the shareholder register if anything looks off." });
      }
    } else if (company) {
      if (company.status !== "Active") {
        c.push({ key: "moc_status", group: "Business", status: "fail", title: `The company is "${company.status.toLowerCase()}" at the Ministry of Commerce`, detail: `${company.name} (${company.registrationNumber}).`, lookAt: "A company that isn't active can't open a merchant account." });
      } else {
        c.push({ key: "moc_status", group: "Business", status: "pass", title: "Company is active at the Ministry of Commerce", detail: `${company.name} · incorporated ${company.incorporated}` });
      }
      if (patent?.taxId && company.taxId !== patent.taxId) {
        c.push({ key: "tin_match", group: "Business", status: "fail", title: "The tax ID on the patent doesn't match the company's tax ID", detail: `Patent: ${patent.taxId}. MOC: ${company.taxId}.` });
      }
      if (id?.fullName) {
        if (company.directors.some((n) => sameName(n, id.fullName))) {
          c.push({ key: "director", group: "Owners", status: "pass", title: "The applicant is a director at the Ministry of Commerce" });
        } else {
          c.push({ key: "director", group: "Owners", status: "fail", title: "The applicant isn't listed as a director at the Ministry of Commerce", detail: `Directors on record: ${company.directors.join(", ")}. Applicant: ${id.fullName}.`, lookAt: "Ask for a board letter that lets the applicant act for the company, or reject." });
        }
      }
      coOwnerChecks(company.shareholders.filter((sh) => sh.percent >= 25 && !sameName(sh.name, id?.fullName)), false);
    }
  }

  // ---------- Screening ----------
  const people = [id?.fullName ? { name: id.fullName, dob: id.dob } : null, ...app.coOwners.filter((x) => x.idData?.fullName).map((x) => ({ name: x.idData!.fullName!, dob: x.idData!.dob }))].filter(Boolean) as { name: string; dob?: string }[];
  const hits = people.map((p) => ({ p, hit: screenName(p.name, p.dob) })).filter((x) => x.hit);
  if (hits.length) {
    for (const h of hits) c.push({ key: `watch_${h.p.name}`, group: "Screening", status: "fail", title: `${h.p.name} matches the ${h.hit!.list.toLowerCase()}`, detail: h.hit!.reason, lookAt: "Confirm with the fraud team before deciding." });
  } else if (people.length) {
    c.push({ key: "watchlist", group: "Screening", status: "pass", title: "No sanctions or watchlist matches", detail: `Screened ${people.length} ${people.length === 1 ? "person" : "people"}.` });
  }

  // ---------- Business activity ----------
  const b = d.business;
  if (b && type) {
    const limit = VOLUME_LIMITS[type];
    if (b.monthlyVolumeUsd > limit) {
      c.push({ key: "volume", group: "Activity", status: "warn", title: `Expected sales are high for ${type === "individual" ? "an individual seller" : type === "registered_shop" ? "a single-owner shop" : "a new company account"}`, detail: `About $${b.monthlyVolumeUsd.toLocaleString()} a month (we expect under $${limit.toLocaleString()}).`, lookAt: "Check the shop photo fits this level of business." });
    } else {
      c.push({ key: "volume", group: "Activity", status: "pass", title: "Expected sales fit the business type", detail: `About $${b.monthlyVolumeUsd.toLocaleString()} a month.` });
    }
    if (REGULATED_CATEGORIES.includes(b.category)) {
      c.push({ key: "category", group: "Activity", status: "warn", title: `"${b.category}" needs a licence`, lookAt: "Ask for the licence before approving." });
    }
  }

  // ---------- Location ----------
  const shop = d.shop;
  if (!shop) {
    c.push({ key: "shop_photo", group: "Location", status: "fail", title: "No shop photo was taken" });
  } else if (shop.lat == null || shop.lng == null) {
    c.push({ key: "location", group: "Location", status: "warn", title: "We couldn't get the phone's location for the shop photo", detail: shop.locationError, lookAt: "Check the shop photo against the address given." });
  } else if (!inCambodia(shop.lat, shop.lng)) {
    c.push({ key: "location", group: "Location", status: "fail", title: "The shop photo was taken outside Cambodia", lookAt: "Look at the map." });
  } else {
    const prov = PROVINCES.find((p) => p.name === b?.province);
    if (prov) {
      const km = distanceKm(prov, { lat: shop.lat, lng: shop.lng });
      if (km > prov.radiusKm) {
        c.push({ key: "location", group: "Location", status: "warn", title: `The shop photo was taken about ${Math.round(km)} km from ${prov.name}`, detail: `The merchant said the shop is in ${prov.name}.`, lookAt: "Look at the map and the shop photo." });
      } else {
        c.push({ key: "location", group: "Location", status: "pass", title: `Shop photo was taken in ${prov.name}, where the merchant said the shop is` });
      }
    }
    if ((shop.accuracyM ?? 0) > 500) {
      c.push({ key: "accuracy", group: "Location", status: "warn", title: "The phone's location was rough", detail: `Accurate to about ${Math.round(shop.accuracyM!)} m.` });
    }
  }

  return c;
}

export function needsHuman(checks: CheckResult[]) {
  return checks.some((x) => x.status !== "pass");
}

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}
