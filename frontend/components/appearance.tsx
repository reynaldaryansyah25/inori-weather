"use client";

import { createContext, useContext, useState } from "react";
import { Lightbulb } from "lucide-react";
import { translator } from "@/lib/i18n";
import type { Language } from "@/lib/models";

type Theme = "light" | "dark";
const Appearance = createContext<{ theme: Theme; select: (theme: Theme) => void } | null>(null);

export function AppearanceProvider({
  initial,
  children,
}: {
  initial: Theme;
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState(initial);
  function select(next: Theme) {
    document.documentElement.dataset.theme = next;
    document.cookie = `inori-theme=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    setTheme(next);
  }
  return <Appearance.Provider value={{ theme, select }}>{children}</Appearance.Provider>;
}

export function useAppearance() {
  const appearance = useContext(Appearance);
  if (!appearance) throw new Error("AppearanceProvider is required.");
  return appearance;
}

export function ThemeToggle({ language = "en" }: { language?: Language }) {
  const { theme, select } = useAppearance();
  const next = theme === "light" ? "dark" : "light";
  const label = translator(language)(next === "dark" ? "switchDark" : "switchLight");
  return (
    <span className="theme-control">
      <button type="button" className="theme-toggle" aria-label={label} onClick={() => select(next)}>
        <Lightbulb size={20} aria-hidden="true" />
      </button>
      <span className="theme-tooltip" aria-hidden="true">{label}</span>
    </span>
  );
}
