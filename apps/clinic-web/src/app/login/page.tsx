import { Suspense } from "react";
import { ClinicSignIn } from "@/features/auth/ClinicSignIn";

export default function LoginPage() {
  return <Suspense fallback={<main className="workspaceLoading"><span className="loadingDot" /><p>Opening sign in…</p></main>}><ClinicSignIn /></Suspense>;
}
