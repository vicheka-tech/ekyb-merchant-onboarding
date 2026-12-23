import { OpsShell } from "@/components/ops/shell";
import { Queue } from "@/components/ops/queue";

export const metadata = { title: "Applications · Ops console" };

export default function OpsHome() {
  return (
    <OpsShell>
      <Queue />
    </OpsShell>
  );
}
