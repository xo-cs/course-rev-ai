"use client";
// Interactive islands of the landing page: sign-in buttons, the hero Tari (eyes follow the mouse,
// clock shows the real time) and the looping "Watch Tari work" agent run. CSS animations only.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ProfileModal } from "@/components/shell/ProfileModal";
import { Tari, type TariMood } from "@/components/tari/Tari";
import { profileStore } from "@/lib/profileStore";

/** "Sign in" opens the demo sign-in, then goes to /reviews. Already signed in: "Open the app". */
export function SignInButton({ programs, variant = "solid", className = "", label = "Sign in" }: { programs: string[]; variant?: "solid" | "outline"; className?: string; label?: string }) {
  const router = useRouter();
  const signedIn = Boolean(profileStore.useValue().name?.trim());
  const [open, setOpen] = useState(false);
  const style = variant === "solid" ? "lp-btn-primary" : "lp-btn-outline";
  return (
    <>
      <button
        type="button"
        onClick={() => (signedIn ? router.push("/reviews") : setOpen(true))}
        className={`inline-flex h-11 items-center justify-center rounded-full px-5 text-[15px] font-semibold transition-colors ${style} ${className}`}
      >
        {signedIn ? "Open the app" : label}
      </button>
      <ProfileModal
        open={open}
        onClose={() => {
          setOpen(false);
          if (profileStore.get().name?.trim()) router.push("/reviews");
        }}
        programs={programs}
      />
    </>
  );
}

/** Big Tari: pupils follow the pointer (mouse only), hands show the current time. */
export function HeroTari() {
  const ref = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState<{ h: number; m: number } | undefined>();

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setTime({ h: d.getHours(), m: d.getMinutes() });
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height * 0.42);
        const len = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, len / 300);
        el.style.setProperty("--px", `${((dx / len) * 5.5 * k).toFixed(2)}px`);
        el.style.setProperty("--py", `${((dy / len) * 7 * k).toFixed(2)}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  const label = time ? `Tari, a clock-faced mascot showing ${String(time.h).padStart(2, "0")}:${String(time.m).padStart(2, "0")}` : "Tari, a clock-faced mascot";
  return (
    <div ref={ref} className="lp-hero-tari">
      <Tari size={300} time={time} title={label} look={{}} className="h-auto w-[min(46vw,300px)]" />
    </div>
  );
}

type Step = { icon: string; text: string; detail: string; mood: TariMood; tone?: "fail" | "fix" | "ok" };
const RUN: Step[] = [
  { icon: "📄", text: "Reading your credits", detail: "credits screenshot · 54 earned, 15 to plan", mood: "thinking" },
  { icon: "🔎", text: "Searching 372 sections", detail: "AI & Big Data · Year 2 · Mon–Thu", mood: "thinking" },
  { icon: "💬", text: "Reading reviews", detail: "38 reviews · workload, exams, teaching", mood: "thinking" },
  { icon: "❌", text: "Clash found", detail: "Statistics 001 overlaps Data Structures, Tue 13:00", mood: "worried", tone: "fail" },
  { icon: "🔁", text: "Retry with section 002", detail: "Statistics 002 · Wed 13:00–15:00", mood: "thinking", tone: "fix" },
  { icon: "✅", text: "All checks passed", detail: "no clashes · 15 credits · real catalog codes", mood: "relieved", tone: "ok" },
  { icon: "🗓️", text: "3 plans ready", detail: "Plan A · Plan B · Plan C", mood: "celebrating", tone: "ok" },
];
const STEP_MS = 1300;
const HOLD_MS = 3200;

/** Looping agent run. With reduced motion it shows the finished run, still. */
export function WatchTari() {
  const [shown, setShown] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => {
        setStill(true);
        setShown(RUN.length);
      }, 0);
      return () => clearTimeout(t);
    }
    let n = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      n = n >= RUN.length ? 0 : n + 1;
      setShown(n);
      t = setTimeout(next, n === RUN.length ? HOLD_MS : n === 0 ? 600 : STEP_MS);
    };
    t = setTimeout(next, 700);
    return () => clearTimeout(t);
  }, []);

  const mood: TariMood = shown === 0 ? "idle" : RUN[shown - 1].mood;
  const moodLabel: Record<string, string> = { idle: "ready", thinking: "thinking", worried: "worried", relieved: "relieved", celebrating: "celebrating" };
  return (
    <div className="lp-card lp-watch grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:p-7">
      <div className="flex items-center gap-3 sm:flex-col sm:items-center sm:justify-start sm:pt-2">
        <span className="tari-halo size-[128px] bg-white">
          <Tari mood={mood} size={104} look={{}} title={`Tari is ${moodLabel[mood]}`} />
        </span>
        <span className="rounded-full bg-accent-orange px-3 py-1 text-xs font-semibold text-black" aria-live="polite">
          Tari is {moodLabel[mood]}
        </span>
      </div>
      <div>
        <p className="text-sm text-neutral-500">
          <span className="font-semibold text-black">You:</span> Plan my next semester. No classes on Friday.
        </p>
        <ol className="mt-3 space-y-2" aria-label="Agent run">
          {RUN.map((s, i) => (
            <li
              key={s.text}
              className={`lp-step flex items-start gap-3 rounded-xl border px-3 py-2.5 ${i < shown ? "lp-step-on" : ""} ${still ? "lp-still" : ""} ${
                s.tone === "fail" ? "border-black border-dashed bg-white" : s.tone === "ok" ? "border-black bg-accent-yellow" : "border-neutral-200 bg-white"
              }`}
              aria-hidden={i < shown ? undefined : true}
            >
              <span aria-hidden className="w-6 text-center text-lg leading-6">
                {s.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{s.text}</span>
                <span className="block text-[13px] text-neutral-500">{s.detail}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
