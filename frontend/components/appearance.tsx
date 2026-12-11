"use client";

import { createContext, useContext, useState } from "react";
import { Moon, Sun } from "lucide-react";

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

export function AppearanceSwitch() {
  const { theme, select } = useAppearance();
  return (
    <div className="appearance-switch" role="group" aria-label="Display theme">
      <button type="button" aria-pressed={theme === "light"} onClick={() => select("light")}>
        <Sun size={14} />
        Light
      </button>
      <button type="button" aria-pressed={theme === "dark"} onClick={() => select("dark")}>
        <Moon size={14} />
        Dark
      </button>
    </div>
  );
}
