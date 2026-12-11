"use client";
import { useEffect, useState } from "react";
import { api, errorMessage } from "./client";

interface Result<T> {
  key: string;
  value?: T;
  error?: string;
}
export function useResource<T>(path: string | null, revision = 0, poll = 0) {
  const [result, setResult] = useState<Result<T>>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load(key: string) {
      try {
        const value = await api<T>(key, { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ key, value });
      } catch (err) {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            key,
            error: errorMessage(err),
            value: previous?.key === key ? previous.value : undefined,
          }));
      } finally {
        if (poll && !controller.signal.aborted) timer = setTimeout(() => void load(key), poll);
      }
    }
    void load(path);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, revision, poll]);
  return result?.key === path ? result : undefined;
}
