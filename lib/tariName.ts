"use client";

// "Hyun Tari": unlocked at 30 points; the student picks the surname in their profile.
import { pointsStore, UNLOCK_NAME_AT } from "./pointsStore";
import { profileStore } from "./profileStore";

const nameOf = (surname: string | null | undefined, points: number) => (surname?.trim() && points >= UNLOCK_NAME_AT ? `${surname.trim()} Tari` : "Tari");

export function useTariName() {
  const p = profileStore.useValue();
  const { total } = pointsStore.usePoints();
  return nameOf(p.tariSurname, total);
}

export const getTariName = () => nameOf(profileStore.get().tariSurname, pointsStore.get().total);
