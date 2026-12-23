import { opsSession } from "@/lib/auth";
import { listApps } from "@/lib/apps";
import { seedIfEmpty } from "@/lib/seed";
import { bad, dynamicRequest, json } from "@/lib/http";

export async function GET(req: Request) {
  await dynamicRequest();
  const officer = await opsSession();
  if (!officer) return bad("Sign in.", 401);
  seedIfEmpty();
  const url = new URL(req.url);
  const apps = listApps({ status: url.searchParams.get("status") ?? undefined, q: url.searchParams.get("q") ?? undefined });
  return json({
    officer,
    items: apps.map((a) => ({
      id: a.id,
      ref: a.ref,
      status: a.status,
      businessType: a.data.businessType,
      name: a.data.business?.shopName ?? a.data.documents?.[0]?.businessName ?? "(no name yet)",
      legalName: a.data.documents?.find((d) => d.kind === "moc_certificate")?.businessName,
      applicant: a.data.idDoc?.fullName,
      province: a.data.business?.province,
      submittedAt: a.submittedAt,
      createdAt: a.createdAt,
      decidedAt: a.decidedAt,
      decidedBy: a.decidedBy,
      assignedTo: a.data.assignedTo?.name,
      fails: a.checks.filter((c) => c.status === "fail").length,
      warns: a.checks.filter((c) => c.status === "warn").length,
      topIssue: a.checks.find((c) => c.status === "fail")?.title ?? a.checks.find((c) => c.status === "warn")?.title,
    })),
  });
}
