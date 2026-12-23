/**
 * Pretend OCR / document-forensics service.
 * Real build: swap for a KYC vendor (document OCR + tamper detection). Here we recognise our bundled
 * sample images by hash and return what a vendor would return. Anything else is "unreadable".
 */
import { sampleIndex } from "../demo";
import type { DocExtraction, DocKind, IdExtraction } from "../types";

export type OcrError = { error: string; code: "unreadable" | "wrong_document" };

const KIND_LABEL: Record<DocKind, string> = {
  moc_certificate: "Ministry of Commerce certificate",
  patent_certificate: "patent tax certificate",
};

export function readBusinessDocument(kind: DocKind, sha: string, fileId: string): DocExtraction | OcrError {
  const hit = sampleIndex().get(sha);
  if (!hit) {
    return { code: "unreadable", error: "We couldn't read this document clearly. Try again in good light, with the whole page in the frame." };
  }
  if (hit.type === "person") {
    return { code: "wrong_document", error: `This looks like an ID card. Please upload your ${KIND_LABEL[kind]}.` };
  }
  const d = hit.item;
  if (d.kind !== kind) {
    return { code: "wrong_document", error: `This looks like a ${KIND_LABEL[d.kind as DocKind]}. Please upload your ${KIND_LABEL[kind]}.` };
  }
  return {
    kind,
    fileId,
    businessName: d.businessName,
    registrationNumber: d.registrationNumber,
    taxId: d.taxId,
    owner: d.owner,
    issued: d.issued,
    validUntil: d.validUntil,
    confidence: d.tampered ? 0.81 : 0.97,
    templateMatch: true,
    tamperSignals: d.tampered
      ? ["The business name looks re-typed on top of the original: different font, and a white box behind the text."]
      : [],
  };
}

export function readIdDocument(sha: string, fileId: string): IdExtraction | OcrError {
  const hit = sampleIndex().get(sha);
  if (!hit) {
    return { code: "unreadable", error: "We couldn't read your ID. Lay it flat, avoid glare, and fit the whole card in the frame." };
  }
  if (hit.type === "document") {
    return { code: "wrong_document", error: "This looks like a business certificate. Please scan the front of your ID card or your passport photo page." };
  }
  const p = hit.item;
  return {
    fileId,
    idType: p.idType as "national_id" | "passport",
    idNumber: p.idNumber,
    fullName: p.fullName,
    dob: p.dob,
    sex: p.sex,
    expiry: p.expiry,
    address: p.address,
    confidence: p.tampered ? 0.84 : 0.98,
    templateMatch: true,
    tamperSignals: p.tampered
      ? ["The photo looks pasted over the card: its background and edges don't match the rest of the card."]
      : [],
  };
}

export function manualIdExtraction(fileId: string, fields: Partial<IdExtraction>): IdExtraction {
  return {
    fileId,
    idType: fields.idType === "passport" ? "passport" : "national_id",
    idNumber: fields.idNumber?.trim(),
    fullName: fields.fullName?.trim().toUpperCase(),
    dob: fields.dob,
    expiry: fields.expiry,
    sex: fields.sex,
    confidence: 0,
    templateMatch: false,
    tamperSignals: [],
  };
}

export function manualDocExtraction(kind: DocKind, fileId: string, fields: Partial<DocExtraction>): DocExtraction {
  return {
    kind,
    fileId,
    businessName: fields.businessName?.trim().toUpperCase(),
    registrationNumber: fields.registrationNumber?.trim(),
    taxId: fields.taxId?.trim().toUpperCase(),
    owner: fields.owner?.trim().toUpperCase(),
    validUntil: fields.validUntil,
    confidence: 0,
    templateMatch: false,
    tamperSignals: [],
  };
}
