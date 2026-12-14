"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChartNoAxesCombined,
  ChevronRight,
  ChevronUp,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
} from "lucide-react";
import { ApiError, api, errorMessage, signOut } from "@/lib/client";
import { translateError, translator } from "@/lib/i18n";
import { clock } from "@/lib/metrics";
import type { Profile } from "@/lib/models";
import { useCurrentWeather } from "@/lib/use-current-weather";
import { useWallClock } from "@/lib/use-wall-clock";
import { Brand } from "./brand";
import { WorkspaceContext, useWorkspace } from "./session";

const pages = [
  { url: "/", label: "dashboard", Icon: LayoutDashboard },
  { url: "/history", label: "historicalData", Icon: ChartNoAxesCombined },
  { url: "/users", label: "userManagement", Icon: Users },
  { url: "/settings", label: "settings", Icon: Settings },
] as const;
function Clocks() {
  const now = useWallClock();
  const { profile } = useWorkspace();
  return (
    <div className="timezone">
      {(["Asia/Jakarta", "Asia/Tokyo"] as const).map((zone, i) => (
        <div className="zone" key={zone}>
          <span>{i ? "JST" : "WIB"}</span>
          <strong>{now ? clock(now, zone, true, profile.language) : "--:--:--"}</strong>
        </div>
      ))}
    </div>
  );
}
function ProfileActions() {
  const router = useRouter();
  const { profile, t } = useWorkspace();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) {
        setExpanded(false);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  async function logout() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setError("");
    try {
      await signOut();
      router.replace("/login");
    } catch (err) {
      setError(errorMessage(err));
      setIsSigningOut(false);
    }
  }

  return (
    <div
      ref={wrapper}
      className="profile-control"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !expanded) return;
        event.stopPropagation();
        setExpanded(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="profile-btn"
        aria-expanded={expanded}
        aria-controls="profile-actions"
        onClick={() => setExpanded((open) => !open)}
      >
        <span className="avatar" aria-hidden="true">
          {profile.full_name
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")}
        </span>
        <span className="profile-label">
          <b>{profile.full_name}</b>
          <small>
            {t(profile.role)}
          </small>
        </span>
        <ChevronUp size={14} aria-hidden="true" />
      </button>
      <div id="profile-actions" className="profile-actions" hidden={!expanded}>
        <button type="button" aria-disabled={isSigningOut} onClick={logout}>
          <LogOut size={15} aria-hidden="true" />
          {t(isSigningOut ? "signingOut" : "signOut")}
        </button>
        {error && <p className="profile-error" role="alert">{translateError(error, t)}</p>}
      </div>
    </div>
  );
}

function StationSidebar({ open, close }: { open: boolean; close: () => void }) {
  const { profile, t } = useWorkspace();
  const path = usePathname();
  function links(start: number, end: number) {
    return pages
      .slice(start, end)
      .filter((p) => p.url !== "/users" || profile.role === "admin")
      .map(({ url, label, Icon }) => (
        <Link
          key={url}
          href={url}
          onClick={close}
          className={"nav-btn" + (path === url ? " active" : "")}
          aria-current={path === url ? "page" : undefined}
        >
          <Icon size={17} />
          {t(label)}
        </Link>
      ));
  }
  return (
    <aside id="navigation" className={"sidebar" + (open ? " open" : "")}>
      <Brand />
      <div className="section-label">{t("monitoring")}</div>
      <nav aria-label={t("monitoring")}>{links(0, 2)}</nav>
      <div className="section-label">{t(profile.role === "admin" ? "administration" : "account")}</div>
      <nav aria-label={t("account")}>{links(2, 4)}</nav>
      <div className="station-card">
        <div className="label">{t("weatherStation")}</div>
        <div className="station-id">
          <span className="dot" />
          {t("stationName")}
        </div>
        <p>PT Inori Asa Karya</p>
        <p>Ecowitt Cloud API v3</p>
      </div>
      <div className="sidebar-bottom">
        <ProfileActions />
      </div>
    </aside>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState("");
  const [profileAttempt, retryProfile] = useState(0);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const language = profile?.language ?? "en";
  const t = useMemo(() => translator(language), [language]);
  useEffect(() => {
    document.documentElement.lang = language;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [language]);
  useEffect(() => {
    let active = true;
    const expired = () => {
      if (active) {
        setProfile(undefined);
        router.replace("/login");
      }
    };
    window.addEventListener("inori-session-ended", expired);
    api<Profile>("/users/me")
      .then((p) => {
        if (active) {
          setProfile(p);
          setError("");
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && [401, 403].includes(err.status)) expired();
        else setError(errorMessage(err));
      });
    return () => {
      active = false;
      window.removeEventListener("inori-session-ended", expired);
    };
  }, [router, profileAttempt]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [close]);
  const current = useCurrentWeather(Boolean(profile));
  if (!profile)
    return (
      <main className="center-state">
        <Brand />
        {error ? (
          <>
            <p role="alert">{translateError(error, t)}</p>
            <button className="btn" onClick={() => retryProfile((v) => v + 1)}>
              {t("retry")}
            </button>
            <Link href="/login">{t("signIn")}</Link>
          </>
        ) : (
          <p role="status">{t("openingStation")}</p>
        )}
      </main>
    );
  const active = pages.find((p) => p.url === path);

  return (
    <WorkspaceContext.Provider
      value={{
        profile,
        t,
        updateProfile: setProfile,
        snapshot: current?.value,
        weatherError: current?.error,
      }}
    >
      <div className="shell">
        <StationSidebar open={open} close={close} />
        {open && <button className="shade" aria-label={t("closeNavigation")} onClick={close} />}
        <div className="main">
          <header className="topbar">
            <button
              className="menu-btn"
              aria-controls="navigation"
              aria-label={t("openNavigation")}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              <Menu size={17} />
            </button>
            <div className="breadcrumb">
              <span>{t("weatherMonitoring")}</span>
              <ChevronRight size={12} />
              <b>{active && t(active.label)}</b>
            </div>
            <Clocks />
          </header>
          <main className="content">{children}</main>
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}
