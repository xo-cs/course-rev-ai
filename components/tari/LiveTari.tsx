"use client";

import { useTariMood } from "@/lib/tariMood";
import { Tari, type TariProps } from "./Tari";

/** Tari following the shared mood (thinking while a reply streams, reactions from the agent). */
export function LiveTari(props: Omit<TariProps, "mood">) {
  const mood = useTariMood();
  return <Tari {...props} mood={mood} />;
}
