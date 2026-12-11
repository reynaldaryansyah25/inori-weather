"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChartNoAxesCombined,
  ChevronRight,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
} from "lucide-react";
import { ApiError, api, demoSession, errorMessage } from "@/lib/client";
import { clock } from "@/lib/metrics";
import type { Profile, Snapshot } from "@/lib/models";
import { useResource } from "@/lib/use-resource";
import { useWallClock } from "@/lib/use-wall-clock";
import { Brand } from "./brand";
import { AppearanceSwitch } from "./appearance";
import { WorkspaceContext, useWorkspace } from "./session";

const pages = [
  { url: "/", label: "Dashboard", Icon: LayoutDashboard },
  { url: "/history", label: "Historical data", Icon: ChartNoAxesCombined },
  { url: "/users", label: "User management", Icon: Users },
  { url: "/settings", label: "Settings", Icon: Settings },
];
function Clocks() {
  const now = useWallClock();
  return (
    <div className="timezone">
      {(["Asia/Jakarta", "Asia/Tokyo"] as const).map((zone, i) => (
        <div className="zone" key={zone}>
          <span>{i ? "JST" : "WIB"}</span>
          <strong>{now ? clock(now, zone, true) : "--:--:--"}</strong>
        </div>
      ))}
    </div>
  );
}
function StationSidebar({
  open,
  close,
  simulated,
}: {
  open: boolean;
  close: () => void;
  simulated: boolean;
}) {
  const { profile } = useWorkspace();
  const path = usePathname();
  function links(start: number, end: number) {
    return pages
      .slice(start, end)
      .filter((p) => p.url !== "/users" || profile?.role === "admin")
      .map(({ url, label, Icon }) => (
        <Link
          key={url}
          href={url}
          onClick={close}
          className={"nav-btn" + (path === url ? " active" : "")}
          aria-current={path === url ? "page" : undefined}
        >
          <Icon size={17} />
          {label}
        </Link>
      ));
  }
  return (
    <aside id="navigation" className={"sidebar" + (open ? " open" : "")}>
      <Brand />
      <div className="section-label">Monitoring</div>
      <nav aria-label="Monitoring">{links(0, 2)}</nav>
      <div className="section-label">{profile.role === "admin" ? "Administration" : "Account"}</div>
      <nav aria-label="Account">{links(2, 4)}</nav>
      <div className="station-card">
        <div className="label">Weather station</div>
        <div className="station-id">
          <span className="dot" />
          Station 01
        </div>
        <p>PT Inori Asa Karya</p>
        <p>{simulated ? "GW1100 / WS69 · simulated" : "Ecowitt Cloud API v3"}</p>
      </div>
      <div className="sidebar-bottom">
        <AppearanceSwitch />
        {(simulated || demoSession) && (
          <div className="demo-notice">
            <strong>{simulated ? "DEMO DATA" : "DEVELOPMENT SESSION"}</strong>
            {simulated ? "Simulated station observations." : "Local development account."}
          </div>
        )}
        <Link href="/settings" onClick={close} className="profile-btn">
          <span className="avatar">
            {profile.full_name
              .split(/\s+/)
              .slice(0, 2)
              .map((x) => x[0])
              .join("")}
          </span>
          <span>
            <b>{profile.full_name}</b>
            <small>
              {profile.role === "admin" ? "Administrator" : "Viewer"}
              {demoSession && " · Demo"}
            </small>
          </span>
          <ChevronRight size={14} />
        </Link>
      </div>
    </aside>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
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
  }, [router, revision]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [close]);
  const current = useResource<Snapshot>(profile ? "/weather/current" : null, revision, 60000);
  if (!profile)
    return (
      <main className="center-state">
        <Brand />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="btn" onClick={() => refresh((v) => v + 1)}>
              Retry
            </button>
            <Link href="/login">Sign in</Link>
          </>
        ) : (
          <p role="status">Opening station…</p>
        )}
      </main>
    );
  const simulated = current?.value?.status.source === "mock";
  const active = pages.find((p) => p.url === path);

  return (
    <WorkspaceContext.Provider
      value={{
        profile,
        updateProfile: setProfile,
        revision,
        snapshot: current?.value,
        weatherError: current?.error,
      }}
    >
      <div className="shell">
        <StationSidebar open={open} close={close} simulated={simulated} />
        {open && <button className="shade" aria-label="Close navigation" onClick={close} />}
        <div className="main">
          <header className="topbar">
            <button
              className="menu-btn"
              aria-controls="navigation"
              aria-label="Open navigation"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              <Menu size={17} />
            </button>
            <div className="breadcrumb">
              <span>Weather monitoring</span>
              <ChevronRight size={12} />
              <b>{active?.label}</b>
            </div>
            <Clocks />
          </header>
          <main className="content">
            {simulated && <span className="mobile-demo">DEMO DATA</span>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {children}
          </main>
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}
