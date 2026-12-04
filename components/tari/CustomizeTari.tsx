"use client";

import { useState } from "react";
import { pointsStore } from "@/lib/pointsStore";
import { profileStore } from "@/lib/profileStore";
import { ACCESSORIES, type AccessoryId, type TariLook } from "@/lib/tariAccessories";
import { saveLook, useTariLook } from "@/lib/tariLook";
import { reactTari } from "@/lib/tariReaction";
import { Tari } from "./Tari";

/** "Customize Tari": accessories unlock with points; one per slot; saved per user. */
export function CustomizeTari() {
  const { total } = pointsStore.usePoints();
  const look = useTariLook();
  const signedIn = Boolean(profileStore.useValue().name?.trim());
  const [preview, setPreview] = useState<AccessoryId | null>(null);
  const shown: TariLook = preview ? { ...look, [ACCESSORIES.find((a) => a.id === preview)!.slot]: preview } : look;
  const next = ACCESSORIES.filter((a) => a.unlockAt > total).sort((a, b) => a.unlockAt - b.unlockAt)[0];

  async function toggle(id: AccessoryId) {
    const a = ACCESSORIES.find((x) => x.id === id)!;
    const on = look[a.slot] === id;
    const nextLook: TariLook = { ...look };
    if (on) delete nextLook[a.slot];
    else nextLook[a.slot] = id;
    await saveLook(nextLook);
    if (!on) reactTari("proud", 2500);
  }

  return (
    <section aria-label="Customize Tari" className="rounded-2xl border border-neutral-300 p-4">
      <div className="flex items-start gap-4">
        <div className="flex size-28 shrink-0 items-center justify-center rounded-2xl bg-accent-yellow-soft">
          <Tari mood={preview ? "happy" : "idle"} size={100} look={shown} title="Tari preview" />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">Customize Tari</p>
          <p className="mt-0.5 text-xs text-neutral-600">Accessories unlock with points. Tari wears them everywhere, in every mood.</p>
          {next && (
            <p className="mt-2 text-xs text-neutral-600">
              Next: <span className="font-semibold text-black">{next.name}</span> at {next.unlockAt} points ({next.unlockAt - total} to go)
            </p>
          )}
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ACCESSORIES.map((a) => {
          const locked = total < a.unlockAt;
          const on = look[a.slot] === a.id;
          return (
            <li key={a.id}>
              <button
                type="button"
                disabled={locked || !signedIn}
                aria-pressed={on}
                onClick={() => void toggle(a.id)}
                onMouseEnter={() => !locked && setPreview(a.id)}
                onMouseLeave={() => setPreview(null)}
                onFocus={() => !locked && setPreview(a.id)}
                onBlur={() => setPreview(null)}
                className={`flex w-full flex-col items-center gap-1 rounded-xl border p-2 text-xs transition-colors ${
                  on ? "border-2 border-black" : "border-neutral-300 hover:border-black"
                } disabled:cursor-not-allowed disabled:border-dashed disabled:text-neutral-400 disabled:hover:border-neutral-300`}
              >
                <span className={locked ? "opacity-30 grayscale" : ""}>
                  <Tari size={44} crop="face" look={{ [a.slot]: a.id }} />
                </span>
                <span className="font-semibold">{a.name}</span>
                <span>{locked ? `Locked · ${a.unlockAt} pts` : on ? "Wearing" : "Wear"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!signedIn && <p className="mt-2 text-xs text-neutral-500">Sign in (demo) to dress up Tari.</p>}
    </section>
  );
}
