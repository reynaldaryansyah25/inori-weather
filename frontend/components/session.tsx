"use client";
import { createContext, useContext } from "react";
import type { Translate } from "@/lib/i18n";
import type { Profile, Snapshot } from "@/lib/models";

interface Workspace {
  profile: Profile;
  t: Translate;
  updateProfile: (p: Profile) => void;
  snapshot?: Snapshot;
  weatherError?: string;
}
export const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace context is required.");
  return value;
}
