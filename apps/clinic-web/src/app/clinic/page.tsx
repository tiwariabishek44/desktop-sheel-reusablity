import { Suspense } from "react";
import { ClinicWorkspace } from "@/shell/ClinicWorkspace";

export default function ClinicPage() {
  return <Suspense fallback={<main className="workspaceLoading"><span className="loadingDot" /><p>Opening your clinic workspace…</p></main>}><ClinicWorkspace /></Suspense>;
}
