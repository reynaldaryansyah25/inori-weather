"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/appearance";
import { StationIllustration } from "@/components/station-illustration";
import { signIn, errorMessage } from "@/lib/client";
import "./login.css";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
      <section className="login-branding" aria-labelledby="login-branding-title">
        <Brand />
        <div className="login-branding-main">
          <p className="eyebrow">Environmental monitoring</p>
          <h2 id="login-branding-title">Weather Monitoring System</h2>
          <p className="login-branding-description">
            Access environmental observations and weather station data from anywhere.
          </p>
          <StationIllustration />
        </div>
        <p className="login-tagline">Creating Hope Through Action</p>
      </section>
      <section className="login-auth" aria-labelledby="sign-in-title">
        <div className="login-theme"><ThemeToggle /></div>
        <div className="login-content">
          <header>
            <p className="eyebrow">Station access</p>
            <h1 id="sign-in-title">Sign in</h1>
            <p className="login-description">Access your weather monitoring dashboard.</p>
          </header>
          <form method="post" onSubmit={submit} aria-busy={busy}>
            <div className="field">
              <label htmlFor="login-email">Email address</label>
              <div className="login-control">
                <Mail size={17} aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  name="email"
                  required
                  autoComplete="username"
                  placeholder="Enter your email"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="login-control">
                <LockKeyhole size={17} aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-controls="login-password"
                  onClick={() => setShowPassword((shown) => !shown)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn primary login-submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
          <div className="login-assistance">
            <p>Need an account or assistance?</p>
            <p>Contact your administrator.</p>
          </div>
        </div>
        <footer className="login-copyright">© {new Date().getUTCFullYear()} PT Inori Asa Karya</footer>
      </section>
    </main>
  );
}
