"use client";
import { useState, type FormEvent } from "react";
import { ThemeToggle } from "@/components/appearance";
import { PageHeading } from "@/components/brand";
import { useWorkspace } from "@/components/session";
import { api, errorMessage } from "@/lib/client";
import { languageNames, translateError } from "@/lib/i18n";
import type { Profile } from "@/lib/models";

export default function SettingsPage() {
  const { profile, updateProfile, snapshot, t } = useWorkspace();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const result = await api<Profile>("/users/" + profile.id, {
        method: "PATCH",
        body: JSON.stringify({
          timezone: data.get("zone"),
          units: data.get("units"),
          language: data.get("language"),
        }),
      });
      updateProfile(result);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const account = [
    [t("name"), profile.full_name],
    [t("email"), profile.email],
    [t("role"), t(profile.role)],
  ];
  return (
    <>
      <PageHeading
        eyebrow={t("accountPreferences")}
        title={t("settings")}
        subtitle={t("settingsSubtitle")}
      />
      <div className="settings-grid">
        <section className="panel settings-panel">
          <h2>{t("accountInformation")}</h2>
          <dl>
            {account.map(([key, value]) => (
              <div className="settings-row" key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="panel settings-panel">
          <h2>{t("displayPreferences")}</h2>
          <div className="theme-setting">
            <span>{t("colorTheme")}</span>
            <ThemeToggle language={profile.language} />
          </div>
          <form onSubmit={save}>
            <label className="field">
              {t("language")}
              <select name="language" defaultValue={profile.language}>
                {Object.entries(languageNames).map(([language, name]) => (
                  <option key={language} value={language} lang={language}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t("measurementUnits")}
              <select name="units" defaultValue={profile.units}>
                <option value="metric">{t("metric")} · °C, km/h, mm, hPa</option>
                <option value="imperial">{t("imperial")} · °F, mph, in, inHg</option>
              </select>
            </label>
            <label className="field">
              {t("displayTimeZone")}
              <select name="zone" defaultValue={profile.timezone}>
                <option value="Asia/Jakarta">{t("jakarta")} · WIB (UTC+7)</option>
                <option value="Asia/Tokyo">{t("tokyo")} · JST (UTC+9)</option>
                <option value="UTC">UTC</option>
              </select>
            </label>
            <button className="btn primary" disabled={busy}>
              {t("savePreferences")}
            </button>
            {saved && (
              <span className="saved" role="status">
                {t("preferencesSaved")}
              </span>
            )}
          </form>
        </section>
      </div>
      {error && (
        <p className="inline-error" role="alert">
          {translateError(error, t)}
        </p>
      )}
      <section className="panel settings-panel integration">
        <h2>{t("stationConnection")}</h2>
        <dl>
          {[
            [t("dataSource"), snapshot ? "Ecowitt Cloud API v3" : t("unavailable")],
            [t("ecowittPolling"), snapshot ? t("seconds", { n: snapshot.status.poll_seconds }) : "—"],
            [t("weatherStorage"), t("memoryCache")],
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
