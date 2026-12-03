"use client";

// The student's Tari look (accessories). Saved per user in the shared store when connected,
// otherwise in this browser. Shown everywhere Tari appears.
import { createLocalStore } from "./localStore";
import { api, isShared } from "./shared";
import type { TariLook } from "./tariAccessories";

export const lookStore = createLocalStore<TariLook>("crai.tari.look.v1", {});
export const useTariLook = () => lookStore.useValue();

/** Saves the look; in shared mode the server checks the unlocks against your points. */
export async function saveLook(look: TariLook) {
  lookStore.set(look);
  if (!isShared()) return true;
  const { ok, data } = await api<{ look?: TariLook }>("/api/data/look", { body: { look } });
  if (ok && data.look) lookStore.set(data.look);
  return ok;
}
