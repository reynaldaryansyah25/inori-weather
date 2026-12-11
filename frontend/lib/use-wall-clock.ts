"use client";
import { useSyncExternalStore } from "react";

function subscribe(tick: () => void) {
  const timer = window.setInterval(tick, 1000);
  return () => window.clearInterval(timer);
}

export function useWallClock(select: (seconds: number) => number = Math.floor) {
  return useSyncExternalStore(
    subscribe,
    () => select(Date.now() / 1000),
    () => null,
  );
}
