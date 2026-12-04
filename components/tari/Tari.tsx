// Tari ("Time + Review"): our original mascot, drawn in SVG from design/tari/tari.png.
// Every expressive part (eyes, lids, pupils, brows, mouths, clock hands, sparkles, zzz)
// is its own element, so moods are pure CSS (tari.module.css). Black, white and grays only.
"use client";

import type { CSSProperties } from "react";
import type { TariLook } from "@/lib/tariAccessories";
import { useTariLook } from "@/lib/tariLook";
import "./tari.css";

const s = new Proxy({} as Record<string, string>, { get: (_, k) => `tari-${String(k)}` });

import type { TariMood } from "./moods";
export type { TariMood } from "./moods";

const INK = "#0a0a0a";
const HAND = "#a3a3a3";
const SHADE = "#e5e5e5";

export interface TariProps {
  mood?: TariMood;
  /** Rendered height in px (width follows the crop). */
  size?: number;
  /** "full" = whole character; "face" = head only (avatars). */
  crop?: "full" | "face";
  className?: string;
  /** Accessible label. Omit for decorative use (aria-hidden). */
  title?: string;
  /** Accessories to wear. Default: the student's own saved look; pass {} for plain Tari. */
  look?: TariLook;
  /** Show a real time on the clock hands (0-23 hours, minutes). Default: Tari's resting pose. */
  time?: { h: number; m: number };
}

const VIEWBOX = { full: "0 0 200 220", face: "18 10 164 172" };

/** One clock hand: drawn pointing right from the nose, then rotated to --a. */
function Hand({ className, length, angle }: { className: string; length: number; angle: number }) {
  return (
    <g className={className} style={{ "--a": `${angle}deg` } as CSSProperties}>
      <line x1="0" y1="0" x2={length - 6} y2="0" stroke={HAND} strokeWidth="4.5" strokeLinecap="round" />
      <path d={`M${length} 0 L${length - 11} -7 L${length - 11} 7 Z`} fill={HAND} stroke={HAND} strokeWidth="2" strokeLinejoin="round" />
    </g>
  );
}

function Sparkle({ x, y, r, className }: { x: number; y: number; r: number; className: string }) {
  const k = r * 0.28;
  return (
    <path
      className={`${s.v} ${className}`}
      d={`M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z`}
      fill={INK}
    />
  );
}

export function Tari({ mood = "idle", size = 120, crop = "full", className = "", title, look, time }: TariProps) {
  const saved = useTariLook();
  const wear = look ?? saved;
  const vb = VIEWBOX[crop];
  const [, , w, h] = vb.split(" ").map(Number);
  const eye = (cx: number) => ({ cx, cy: 90, rx: 15, ry: 21 });

  return (
    <svg
      viewBox={vb}
      width={(size * w) / h}
      height={size}
      className={`${s.root} ${s[mood]} ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-mood={mood}
    >
      {crop === "full" && <ellipse cx="100" cy="207" rx="46" ry="7" fill={SHADE} />}

      <g className={s.body}>
        {crop === "full" && (
          <>
            {/* feet + collar */}
            <path
              d="M84 191 C80 206 92 212 96 200 C98 211 103 211 105 200 C109 212 121 206 116 191 Z"
              fill="#fff"
              stroke={INK}
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <ellipse cx="100" cy="189" rx="32" ry="9.5" fill="#fff" stroke={INK} strokeWidth="4.5" />
          </>
        )}

        {/* hair (hidden under hats, except the bow) */}
        <g display={wear.hat && wear.hat !== "bow" ? "none" : undefined} stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M83 40 Q78 30 71 24" />
          <path d="M100 37 L100 19" />
          <path d="M117 40 Q122 30 129 24" />
        </g>

        {/* head with a soft gray shade at the bottom */}
        <clipPath id="tari-head">
          <circle cx="100" cy="112" r="74" />
        </clipPath>
        <circle cx="100" cy="112" r="74" fill={SHADE} />
        <circle cx="100" cy="105" r="72" fill="#fff" clipPath="url(#tari-head)" />
        <circle cx="100" cy="112" r="74" fill="none" stroke={INK} strokeWidth="5" />

        {/* clock hands (behind the eyes, from the nose) */}
        <g transform="translate(100 118)">
          {time ? (
            <>
              {/* minute hand long, hour hand short; SVG 0deg points to 3 o'clock */}
              <Hand className={s.handA} length={64} angle={time.m * 6 - 90} />
              <Hand className={s.handB} length={52} angle={((time.h % 12) + time.m / 60) * 30 - 90} />
            </>
          ) : (
            <>
              <Hand className={s.handA} length={58} angle={-138} />
              <Hand className={s.handB} length={56} angle={-6} />
            </>
          )}
        </g>

        {/* eyebrows (hidden unless the mood uses them) */}
        <g stroke={INK} strokeWidth="4.5" strokeLinecap="round">
          <line className={`${s.v} ${s.brow} ${s.browL}`} x1="71" y1="60" x2="93" y2="60" />
          <line className={`${s.v} ${s.brow} ${s.browR}`} x1="107" y1="60" x2="129" y2="60" />
        </g>

        {/* open eyes: white, pupils, lids (lids blink / droop) */}
        <g className={`${s.v} ${s.eyesOpen}`}>
          {[82, 118].map((cx) => (
            <g key={cx}>
              <ellipse {...eye(cx)} fill="#fff" stroke={INK} strokeWidth="4" />
              <g className={s.pupils}>
                <ellipse cx={cx} cy="93" rx="7.5" ry="10" fill={INK} />
                <circle cx={cx + 2.4} cy="89" r="2.2" fill="#fff" />
              </g>
              <ellipse {...eye(cx)} className={s.lid} fill="#fff" stroke={INK} strokeWidth="4" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </g>
        {/* ^ ^ eyes (celebrating, proud) */}
        <g className={`${s.v} ${s.eyesHappy}`} stroke={INK} strokeWidth="4.5" strokeLinecap="round" fill="none">
          <path d="M68 97 Q82 74 96 97" />
          <path d="M104 97 Q118 74 132 97" />
        </g>
        {/* content closed eyes (relieved) */}
        <g className={`${s.v} ${s.eyesContent}`} stroke={INK} strokeWidth="4.5" strokeLinecap="round" fill="none">
          <path d="M68 89 Q82 105 96 89" />
          <path d="M104 89 Q118 105 132 89" />
        </g>

        {/* nose (the clock's center) */}
        <circle cx="100" cy="118" r="8.5" fill={INK} />

        {/* mouths */}
        <g stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <g className={`${s.v} ${s.mSmile}`}>
            <path d="M63 137 Q100 176 137 137" />
            <path d="M57 131 L67 141" />
            <path d="M133 141 L143 131" />
          </g>
          <g className={`${s.v} ${s.mOpen}`}>
            <path d="M64 134 Q100 140 136 134 Q130 175 100 176 Q70 175 64 134 Z" fill={INK} />
            <path d="M84 165 Q100 154 116 165 Q108 173 100 173 Q92 173 84 165 Z" fill="#737373" stroke="none" />
          </g>
          <path className={`${s.v} ${s.mSoft}`} d="M76 142 Q100 162 124 142" />
          <path className={`${s.v} ${s.mSmall}`} d="M88 150 q6 -5 12 0 t12 0" />
          <ellipse className={`${s.v} ${s.mO}`} cx="103" cy="150" rx="6" ry="5.5" />
          <path className={`${s.v} ${s.mSleepy}`} d="M92 150 Q100 155 108 150" />
          <path className={`${s.v} ${s.mSad}`} d="M84 156 Q100 145 116 156" />
        </g>

        {/* sweat drop (relieved) */}
        <path className={`${s.v} ${s.drop}`} d="M150 74 Q157 86 150 90 Q143 86 150 74 Z" fill="#d4d4d4" stroke={INK} strokeWidth="2.5" />

        <Accessories look={wear} full={crop === "full"} />
      </g>

      {/* sparkles (celebrating; one for proud) */}
      <Sparkle className={`${s.sparkle} ${s.sparkleOne}`} x={170} y={44} r={11} />
      <Sparkle className={s.sparkle} x={30} y={60} r={8} />
      <Sparkle className={s.sparkle} x={178} y={150} r={7} />
      <Sparkle className={s.sparkle} x={22} y={156} r={10} />

      {/* zzz (sleepy) */}
      <g fill={INK} fontFamily="var(--font-geist-sans), system-ui, sans-serif" fontWeight="700">
        <text className={`${s.v} ${s.zzz}`} x="150" y="52" fontSize="20">
          z
        </text>
        <text className={`${s.v} ${s.zzz} ${s.zzz2}`} x="162" y="36" fontSize="16">
          z
        </text>
        <text className={`${s.v} ${s.zzz} ${s.zzz3}`} x="172" y="22" fontSize="13">
          z
        </text>
      </g>
    </svg>
  );
}

const GRAY = "#737373";

/** Accessories drawn on top of the head, inside the body group so they move with every mood. */
function Accessories({ look, full }: { look: TariLook; full: boolean }) {
  return (
    <g data-accessories="">
      {look.neck === "scarf" && (
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
          {full && <path d="M126 184 L140 214 L122 217 L112 188 Z" fill="#fff" />}
          <path d="M42 164 Q100 198 158 164 L162 180 Q100 214 38 180 Z" fill="#fff" />
          <g stroke={GRAY} strokeWidth="3.5" strokeLinecap="round">
            <path d="M62 178 L60 191" />
            <path d="M82 186 L81 199" />
            <path d="M118 186 L119 199" />
            <path d="M138 178 L140 191" />
          </g>
        </g>
      )}
      {look.ears === "headphones" && (
        <g>
          <path d="M28 108 Q28 20 100 20 Q172 20 172 108" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
          <rect x="16" y="90" width="24" height="46" rx="10" fill={INK} />
          <rect x="160" y="90" width="24" height="46" rx="10" fill={INK} />
          <rect x="22" y="98" width="8" height="30" rx="4" fill={GRAY} />
          <rect x="170" y="98" width="8" height="30" rx="4" fill={GRAY} />
        </g>
      )}
      {look.eyes === "glasses" && (
        <g fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round">
          <ellipse cx="82" cy="90" rx="18.5" ry="24" fill="rgba(229,229,229,0.25)" />
          <ellipse cx="118" cy="90" rx="18.5" ry="24" fill="rgba(229,229,229,0.25)" />
          <path d="M96.5 84 Q100 80 103.5 84" />
          <path d="M63.5 84 L32 78" />
          <path d="M136.5 84 L168 78" />
        </g>
      )}
      {look.hat === "cap" && (
        <g stroke={INK} strokeWidth="4.5" strokeLinejoin="round">
          <path d="M47 58 Q49 15 100 14 Q151 15 153 58 Z" fill="#fff" />
          <path d="M100 16 L100 56" stroke={GRAY} strokeWidth="3" />
          <path d="M38 57 Q100 74 162 57 Q100 64 38 57 Z" fill={INK} />
          <circle cx="100" cy="15" r="4.5" fill={INK} stroke="none" />
        </g>
      )}
      {look.hat === "beret" && (
        <g>
          <ellipse cx="94" cy="40" rx="66" ry="22" transform="rotate(-9 94 40)" fill={INK} />
          <path d="M42 56 Q100 72 150 48" fill="none" stroke={GRAY} strokeWidth="3" strokeLinecap="round" />
          <path d="M96 20 Q99 10 106 12" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        </g>
      )}
      {look.hat === "bow" && (
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round" transform="rotate(14 140 46)">
          <path d="M140 46 L116 30 Q108 46 116 62 Z" fill="#fff" />
          <path d="M140 46 L164 30 Q172 46 164 62 Z" fill="#fff" />
          <path d="M122 40 L130 46 M158 40 L150 46" stroke={GRAY} strokeWidth="3" strokeLinecap="round" />
          <circle cx="140" cy="46" r="7" fill={INK} />
        </g>
      )}
      {look.hat === "gradcap" && (
        <g strokeLinejoin="round">
          <path d="M56 40 L56 60 Q100 76 144 60 L144 40 Z" fill="#262626" />
          <path d="M100 12 L180 33 L100 54 L20 33 Z" fill={INK} />
          <circle cx="100" cy="33" r="3.5" fill={GRAY} />
          <path d="M100 33 L164 40 L164 70" fill="none" stroke={GRAY} strokeWidth="3" strokeLinecap="round" />
          <path d="M159 68 L169 68 L171 84 L157 84 Z" fill={GRAY} />
        </g>
      )}
    </g>
  );
}
