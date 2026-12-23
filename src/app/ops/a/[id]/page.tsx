import { Suspense } from "react";
import { OpsShell } from "@/components/ops/shell";
import { CaseView } from "@/components/ops/case";

export const metadata = { title: "Application · Ops console" };

export default function CasePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <OpsShell>
        <CaseView />
      </OpsShell>
    </Suspense>
  );
}
