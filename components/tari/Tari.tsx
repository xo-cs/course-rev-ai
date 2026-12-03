// Tari ("Time + Review"): our original mascot, drawn in SVG from design/tari/tari.png.
// Every expressive part (eyes, lids, pupils, brows, mouths, clock hands, sparkles, zzz)
// is its own element, so moods are pure CSS (tari.module.css). Black, white and grays only.
import type { CSSProperties } from "react";
import "./tari.css";

const s = new Proxy({} as Record<string, string>, { get: (_, k) => `tari-${String(k)}` });

export const TARI_MOODS = ["idle", "thinking", "happy", "worried", "relieved", "celebrating", "proud", "sleepy", "sad"] as const;
export type TariMood = (typeof TARI_MOODS)[number];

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

export function Tari({ mood = "idle", size = 120, crop = "full", className = "", title }: TariProps) {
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

        {/* hair */}
        <g stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none">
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
          <Hand className={s.handA} length={58} angle={-138} />
          <Hand className={s.handB} length={56} angle={-6} />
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
