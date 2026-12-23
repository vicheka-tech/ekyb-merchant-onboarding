/** Pretend Ministry of Commerce (MOC) business registry lookup. Real build: MOC online registration API. */
import { demoData } from "../demo";

export function lookupCompany(registrationNumber?: string) {
  if (!registrationNumber) return null;
  const n = registrationNumber.replace(/\D/g, "").padStart(8, "0");
  return demoData.mocRegistry.find((c) => c.registrationNumber === n) ?? null;
}

/** The company this certificate is for. A number that belongs to a company with another name doesn't count:
 *  it's a typo or someone else's number, and we'd show the wrong shareholders. */
export function companyOnCertificate(doc?: { registrationNumber?: string; businessName?: string }) {
  const c = lookupCompany(doc?.registrationNumber);
  const core = (s?: string) => normName(s).replace(/\b(CO|LTD|PLC|COMPANY|LIMITED)\b/g, "").replace(/\s+/g, " ").trim();
  return c && core(c.name) === core(doc?.businessName) ? c : null;
}

export function normName(s?: string) {
  return (s ?? "")
    .toUpperCase()
    .replace(/[^A-Z ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export function sameName(a?: string, b?: string) {
  return !!a && !!b && normName(a) === normName(b);
}
