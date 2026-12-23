import { Suspense } from "react";
import CoOwnerApp from "@/components/co-owner-app";

export const metadata = { title: "Confirm your identity · Demo Bank" };

export default function CoOwnerPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <CoOwnerApp />
    </Suspense>
  );
}
