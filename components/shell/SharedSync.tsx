"use client";

import { useEffect } from "react";
import { pointsStore } from "@/lib/pointsStore";
import { profileStore } from "@/lib/profileStore";
import { reviewsStore } from "@/lib/reviewsStore";

/** Keeps the shared-store cache fresh: on load, when the tab gets focus, every 30 s, and on sign-in. */
export function SharedSync() {
  const name = profileStore.useValue().name?.trim() ?? "";
  useEffect(() => {
    let alive = true;
    const sync = async () => {
      if (!alive || document.visibilityState === "hidden") return;
      await reviewsStore.hydrate();
      await pointsStore.hydrate();
    };
    void sync();
    const onVis = () => void sync();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    const t = window.setInterval(sync, 30_000);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
      window.clearInterval(t);
    };
  }, [name]);
  return null;
}
