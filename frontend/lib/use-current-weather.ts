"use client";

import { useEffect, useState } from "react";
import { ApiError, api, errorMessage } from "./client";
import type { Snapshot } from "./models";

interface CurrentWeather {
  value?: Snapshot;
  error?: string;
}

export function useCurrentWeather(enabled: boolean) {
  const [current, setCurrent] = useState<CurrentWeather>();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let afterAttempt: number | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;

    async function follow() {
      const query = afterAttempt === undefined ? "" : `?after_attempt=${afterAttempt}`;
      try {
        const value = await api<Snapshot>(`/weather/current${query}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setCurrent({ value });
        afterAttempt = value.status.last_attempt ?? 0;
        void follow();
      } catch (error) {
        if (controller.signal.aborted || (error instanceof ApiError && error.status === 401)) {
          return;
        }
        setCurrent((previous) => ({ value: previous?.value, error: errorMessage(error) }));
        retry = setTimeout(() => void follow(), 5000);
      }
    }

    void follow();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [enabled]);

  return enabled ? current : undefined;
}
