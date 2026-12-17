"use client";

import { onAuthStateChanged, signInWithEmailAndPassword } from "firebase/auth";
import { Eye, EyeOff } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { clinicAuth, clinicAuthReady } from "@/shared/auth/firebaseClient";

function readableSignInError(code: string | undefined): string {
  if (code === "auth/invalid-credential" || code === "auth/user-not-found" || code === "auth/wrong-password") {
    return "That email or password is not recognised.";
  }
  if (code === "auth/too-many-requests") return "Too many sign-in attempts. Please try again shortly.";
  return "We could not sign you in. Please try again.";
}

function waitForAuthStartup(): Promise<void> {
  return Promise.race([
    clinicAuthReady,
    new Promise<void>((resolve) => setTimeout(resolve, 2_000)),
  ]);
}

export function ClinicSignIn() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const postSignInPath = next?.startsWith("/clinic?") || next === "/clinic" ? next : "/clinic";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribe = () => {};
    void waitForAuthStartup().then(() => {
      unsubscribe = onAuthStateChanged(clinicAuth, (user) => {
        if (user) router.replace(postSignInPath);
      });
    });
    return () => unsubscribe();
  }, [postSignInPath, router]);

  async function signIn(emailInput: string, passwordInput: string) {
    setBusy(true);
    setError(null);
    try {
      await waitForAuthStartup();
      await signInWithEmailAndPassword(clinicAuth, emailInput.trim(), passwordInput);
      router.replace(postSignInPath);
    } catch (cause) {
      const code = typeof cause === "object" && cause !== null && "code" in cause
        ? String(cause.code)
        : undefined;
      setError(readableSignInError(code));
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await signIn(email, password);
  }

  return (
    <main className="authPage">
      <section className="authBrand" aria-label="Sajilo Dental introduction">
        <span className="brandMark">SD</span>
        <div>
          <p className="eyebrow">Sajilo Dental SaaS</p>
          <h1>A calm start to every clinic day.</h1>
          <p>Sign in to your clinic workspace. Your account opens only the clinic it belongs to.</p>
        </div>
      </section>
      <section className="authCard" aria-labelledby="clinic-sign-in-title">
        <p className="eyebrow">Clinic workspace</p>
        <h2 id="clinic-sign-in-title">Welcome back</h2>
        <p className="authHint">Use the clinic login email supplied during onboarding.</p>
        <form onSubmit={submit} className="authForm">
          <label>
            <span>Clinic login email</span>
            <input
              autoComplete="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              placeholder="abc@sphirontech.com"
            />
          </label>
          <label>
            <span>Password</span>
            <span className="passwordField">
              <input
                autoComplete="current-password"
                type={passwordVisible ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                placeholder="Enter your password"
              />
              <button
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                aria-pressed={passwordVisible}
                className="passwordVisibilityButton"
                onClick={() => setPasswordVisible((visible) => !visible)}
                type="button"
              >
                {passwordVisible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </span>
          </label>
          {error && <p className="formError" role="alert">{error}</p>}
          <button className="primaryAction" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Open clinic workspace"}
          </button>
        </form>
        <p className="authSupport">Need help accessing your clinic? Contact your clinic administrator.</p>
      </section>
    </main>
  );
}
