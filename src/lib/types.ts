export type BusinessType = "individual" | "registered_shop" | "company";

export type AppStatus =
  | "draft"
  | "awaiting_coowners"
  | "auto_approved"
  | "pending_review"
  | "info_requested"
  | "approved"
  | "rejected";

export type Step =
  | "business_type"
  | "documents"
  | "confirm_documents"
  | "business_info"
  | "id_scan"
  | "selfie"
  | "co_owners"
  | "shop_photo"
  | "review"
  | "done";

export type DocKind = "moc_certificate" | "patent_certificate";

export interface DocExtraction {
  kind: DocKind;
  fileId: string;
  businessName?: string;
  registrationNumber?: string;
  taxId?: string;
  owner?: string;
  issued?: string;
  validUntil?: string;
  confidence: number; // 0..1
  templateMatch: boolean; // looks like a genuine GDT / MOC certificate layout
  tamperSignals: string[]; // plain-language reasons
  readFrom?: "ocr"; // read from the photo and not changed by the merchant
}

export interface IdExtraction {
  fileId: string;
  idType: "national_id" | "passport";
  idNumber?: string;
  fullName?: string;
  dob?: string;
  sex?: string;
  expiry?: string;
  address?: string;
  confidence: number;
  templateMatch: boolean;
  tamperSignals: string[];
  readFrom?: "mrz"; // read from the card's machine-readable lines and not changed by the merchant
}

export interface SelfieResult {
  fileId: string;
  extraFileIds: string[];
  liveness: { passed: boolean; method: "active" | "passive"; score: number; detail: string };
  faceMatch: { score: number; passed: boolean };
}

export interface ShopPhoto {
  fileId: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  capturedAt: string;
  locationError?: string;
}

export interface BusinessInfo {
  shopName: string;
  category: string;
  description?: string;
  monthlyVolumeUsd: number;
  province: string;
  address: string;
  phoneForPayments?: string;
}

export interface CoOwner {
  id: string;
  token: string;
  name: string;
  percent: number;
  phone: string;
  status: "invited" | "completed";
  idData?: IdExtraction;
  selfie?: SelfieResult;
  invitedAt: string;
  completedAt?: string;
}

export interface CheckResult {
  key: string;
  group: "Identity" | "Business" | "Owners" | "Location" | "Screening" | "Activity";
  status: "pass" | "warn" | "fail";
  title: string; // plain language
  detail?: string;
  lookAt?: string; // what the officer should look at
}

export interface InfoRequest {
  items: ("documents" | "extra_document" | "id_scan" | "selfie" | "shop_photo" | "business_info")[];
  note: string;
  done?: string[]; // what the merchant has already sent again
  requestedBy: string;
  requestedAt: string;
}

export interface AppData {
  businessType?: BusinessType;
  documents?: DocExtraction[];
  documentsConfirmed?: boolean;
  business?: BusinessInfo;
  idDoc?: IdExtraction;
  selfie?: SelfieResult;
  shop?: ShopPhoto;
  coOwnersAcknowledged?: boolean;
  infoRequest?: InfoRequest;
  extraDocs?: { fileId: string; uploadedAt: string }[];
  assignedTo?: { name: string; at: string };
  declaredOwners?: { name: string; percent: number }[]; // co-owners typed by the applicant when the MOC registry has no record
  noOtherOwners?: boolean; // applicant says nobody else owns 25% or more (registry has no record to check)
  idChangedFrom?: string; // set when an ID for a different person is scanned after submitting
  demo?: { forceLivenessFail?: boolean; forceFaceMismatch?: boolean };
}

export interface Application {
  id: string;
  ref: string; // human friendly e.g. MB-2412-0042
  phone: string;
  status: AppStatus;
  step: Step;
  data: AppData;
  coOwners: CoOwner[];
  checks: CheckResult[];
  merchantId?: string;
  khqr?: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface AuditEntry {
  id: number;
  appId: string;
  actor: string;
  action: string;
  note?: string;
  createdAt: string;
}
