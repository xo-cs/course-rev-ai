// Tari's accessories (client + server). Unlock with points; one item per slot. Black, white and grays only.
export type AccessorySlot = "hat" | "eyes" | "ears" | "neck";
export type AccessoryId = "cap" | "beret" | "bow" | "glasses" | "headphones" | "scarf" | "gradcap";

export const ACCESSORIES: { id: AccessoryId; name: string; slot: AccessorySlot; unlockAt: number }[] = [
  { id: "glasses", name: "Glasses", slot: "eyes", unlockAt: 20 },
  { id: "cap", name: "Cap", slot: "hat", unlockAt: 20 },
  { id: "bow", name: "Bow", slot: "hat", unlockAt: 40 },
  { id: "scarf", name: "Scarf", slot: "neck", unlockAt: 40 },
  { id: "beret", name: "Beret", slot: "hat", unlockAt: 60 },
  { id: "headphones", name: "Headphones", slot: "ears", unlockAt: 60 },
  { id: "gradcap", name: "Graduation cap", slot: "hat", unlockAt: 100 },
];

export type TariLook = Partial<Record<AccessorySlot, AccessoryId>>;

/** Keeps only known items in their own slot that the points total has unlocked. */
export function cleanLook(v: unknown, points: number): TariLook {
  const out: TariLook = {};
  if (!v || typeof v !== "object") return out;
  for (const [slot, id] of Object.entries(v as Record<string, unknown>)) {
    const a = ACCESSORIES.find((x) => x.id === id && x.slot === slot);
    if (a && points >= a.unlockAt) out[a.slot] = a.id;
  }
  return out;
}
