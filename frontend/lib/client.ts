import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "./models";

export const demoSession =
  process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEMO_SESSION !== "false";
const sessionKey = "inori.development.token";
let client: SupabaseClient | undefined;
function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new Error("Supabase sign-in is not configured. Contact your administrator.");
  return (client ??= createClient(url, key));
}
async function token() {
  if (demoSession) return sessionStorage.getItem(sessionKey);
  const { data, error } = await supabase().auth.getSession();
  if (error) throw error;
  return data.session?.access_token;
}
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}
async function request(
  path: string,
  options: RequestInit,
  authenticated: boolean,
): Promise<Response> {
  const access = authenticated ? await token() : null;
  if (authenticated && !access) throw new ApiError("Sign in to continue.", 401);
  const response = await fetch("/api" + path, {
    ...options,
    cache: "no-store",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(access ? { Authorization: "Bearer " + access } : {}),
    },
  });
  if (!response.ok) {
    const payload = response.headers.get("content-type")?.includes("json")
      ? await response.json()
      : null;
    if (
      authenticated &&
      (response.status === 401 || payload?.detail === "Your account is inactive.")
    ) {
      window.dispatchEvent(new Event("inori-session-ended"));
    }
    throw new ApiError(
      typeof payload?.detail === "string" ? payload.detail : "Station service is unavailable.",
      response.status,
    );
  }
  return response;
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
  authenticated = true,
): Promise<T> {
  const response = await request(path, options, authenticated);
  return response.json();
}
export async function signIn(email: string, password: string) {
  if (demoSession) {
    const session = await api<{ access_token: string }>(
      "/demo/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false,
    );
    sessionStorage.setItem(sessionKey, session.access_token);
  } else {
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
  }
  return api<Profile>("/users/me");
}
export async function signOut() {
  if (demoSession) {
    await request("/demo/logout", { method: "POST" }, true);
    sessionStorage.removeItem(sessionKey);
  } else {
    const { error } = await supabase().auth.signOut({ scope: "local" });
    if (error) throw error;
  }
}
