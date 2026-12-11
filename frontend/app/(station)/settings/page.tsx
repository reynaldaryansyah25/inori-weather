"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { PageHeading } from "@/components/brand";
import { useWorkspace } from "@/components/session";
import { api, demoSession, errorMessage, signOut } from "@/lib/client";
import type { Profile } from "@/lib/models";

export default function SettingsPage() {
  const { profile, updateProfile, snapshot } = useWorkspace();
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<Profile>("/users/" + profile.id, {
        method: "PATCH",
        body: JSON.stringify({ timezone: data.get("zone"), units: data.get("units") }),
      });
      updateProfile(result);
      setNotice("Preferences saved.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    setError("");
    try {
      await signOut();
      router.replace("/login");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  const account = [
    ["Name", profile.full_name],
    ["Email", profile.email],
    ["Role", profile.role === "admin" ? "Administrator" : "Viewer"],
    ["Session", demoSession ? "Local development" : "Supabase Auth"],
  ];
  return (
    <>
      <PageHeading
        eyebrow="Account / Preferences"
        title="Settings"
        subtitle="Manage your station display and account."
      />
      <div className="settings-grid">
        <section className="panel settings-panel">
          <h2>Account information</h2>
          <dl>
            {account.map(([key, value]) => (
              <div className="settings-row" key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <button className="btn" disabled={busy} onClick={logout}>
            <LogOut size={14} />
            Sign out
          </button>
        </section>
        <section className="panel settings-panel">
          <h2>Display preferences</h2>
          <form onSubmit={save}>
            <label className="field">
              Measurement units
              <select name="units" defaultValue={profile.units}>
                <option value="metric">Metric · °C, km/h, mm, hPa</option>
                <option value="imperial">Imperial · °F, mph, in, inHg</option>
              </select>
            </label>
            <label className="field">
              Display time zone
              <select name="zone" defaultValue={profile.timezone}>
                <option value="Asia/Jakarta">Jakarta · WIB (UTC+7)</option>
                <option value="Asia/Tokyo">Tokyo · JST (UTC+9)</option>
                <option value="UTC">UTC</option>
              </select>
            </label>
            <button className="btn primary" disabled={busy}>
              Save preferences
            </button>
            {notice && (
              <span className="saved" role="status">
                {notice}
              </span>
            )}
          </form>
        </section>
      </div>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      <section className="panel settings-panel integration">
        <h2>Station connection</h2>
        <dl>
          {[
            [
              "Data source",
              snapshot
                ? snapshot.status.source === "mock"
                  ? "DEMO DATA · Simulation"
                  : "Ecowitt Cloud API v3"
                : "Unavailable",
            ],
            ["Polling interval", snapshot ? snapshot.status.poll_seconds + " seconds" : "—"],
            ["Weather storage", "In-memory cache"],
          ].map(([key, value]) => (
            <div key={key} className="settings-row">
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
