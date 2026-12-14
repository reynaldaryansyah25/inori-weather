import type { Profile } from "./models";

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
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (options.method && !["GET", "HEAD"].includes(options.method.toUpperCase())) {
    headers.set("X-Requested-With", "XMLHttpRequest");
  }
  const response = await fetch("/api" + path, {
    ...options,
    cache: "no-store",
    credentials: "same-origin",
    headers,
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
  return api<Profile>(
    "/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }, false
  );
}
export async function signOut() {
  await request("/auth/logout", { method: "POST" }, true);
}
