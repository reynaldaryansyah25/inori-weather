"use client";
import { createContext, useContext } from "react";
import type { Profile, Snapshot } from "@/lib/models";

export interface Workspace {
  profile: Profile;
  updateProfile: (p: Profile) => void;
  revision: number;
  snapshot?: Snapshot;
  weatherError?: string;
}
export const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace context is required.");
  return value;
}
