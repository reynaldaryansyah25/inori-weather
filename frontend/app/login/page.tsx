"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { AppearanceSwitch } from "@/components/appearance";
import { demoSession, signIn, errorMessage } from "@/lib/client";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await signIn(String(form.get("email")).trim(), String(form.get("password")));
      router.replace("/");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <div className="login-box">
        <div className="login-tools">
          <Brand />
          <AppearanceSwitch />
        </div>
        <div className="panel login-panel">
          <p className="eyebrow">Station access</p>
          <h1>Sign in</h1>
          <p className="subhead">PT Inori Asa Karya · Weather monitoring</p>
          <form onSubmit={submit}>
            <label className="field">
              Email address
              <input
                type="email"
                name="email"
                required
                autoComplete="username"
                defaultValue={demoSession ? "admin@inori.example" : ""}
              />
            </label>
            <label className="field">
              Password
              <input
                type="password"
                name="password"
                required
                autoComplete="current-password"
                defaultValue={demoSession ? "StationDemo01!" : ""}
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
              <ArrowRight size={15} />
            </button>
          </form>
          {demoSession && (
            <aside className="demo-notice">
              <strong>DEVELOPMENT SESSION</strong>Demo administrator credentials are prefilled.
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}
