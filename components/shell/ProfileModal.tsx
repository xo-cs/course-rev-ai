"use client";

import Link from "next/link";
import { useState } from "react";
import { CustomizeTari } from "@/components/tari/CustomizeTari";
import { Modal } from "@/components/ui/Modal";
import { profileStore } from "@/lib/profileStore";
import { sharedMode } from "@/lib/shared";
import { HELPFUL_POINTS, pointsStore, REVIEW_POINTS, UNLOCK_NAME_AT } from "@/lib/pointsStore";
import type { Profile } from "@/lib/types";

export function ProfileModal({ open, onClose, programs }: { open: boolean; onClose: () => void; programs: string[] }) {
  return (
    <Modal open={open} onClose={onClose} title="Demo sign in">
      {/* Re-mount the form each time it opens so it starts from the saved profile. */}
      {open && <ProfileForm programs={programs} onDone={onClose} />}
      {open && (
        <nav aria-label="More" className="mt-6 flex gap-2 border-t border-neutral-200 pt-4">
          <Link href="/qr" onClick={onClose} className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-black text-sm font-semibold hover:bg-neutral-100">
            Share (QR code)
          </Link>
          <Link href="/admin" onClick={onClose} className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-neutral-300 text-sm font-medium hover:border-black">
            Admin
          </Link>
        </nav>
      )}
    </Modal>
  );
}

export function ProfileFields({
  draft,
  setDraft,
  programs,
  nameError,
}: {
  draft: Profile;
  setDraft: (p: Profile) => void;
  programs: string[];
  nameError?: string;
}) {
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-[15px] font-semibold">Your name</span>
        <input
          value={draft.name ?? ""}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          maxLength={40}
          autoComplete="name"
          placeholder="e.g. Aziz Karimov"
          aria-invalid={nameError ? true : undefined}
          className={`h-12 w-full rounded-xl border px-3 text-base hover:border-black ${nameError ? "border-black ring-2 ring-black" : "border-neutral-300"}`}
        />
        {nameError && <span className="mt-1.5 block text-sm font-medium" role="alert">{nameError}</span>}
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[15px] font-semibold">Major / program</span>
        <select
          value={draft.program ?? ""}
          onChange={(e) => setDraft({ ...draft, program: e.target.value || null })}
          className="h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base hover:border-black"
        >
          <option value="">Not set</option>
          {programs.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend className="mb-1.5 block text-[15px] font-semibold">Year</legend>
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((y) => {
            const on = draft.year === y;
            return (
              <button
                key={y}
                type="button"
                aria-pressed={on}
                onClick={() => setDraft({ ...draft, year: on ? null : y })}
                className={`h-11 rounded-xl border text-[15px] font-medium transition-colors ${
                  on ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"
                }`}
              >
                Year {y}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 block text-[15px] font-semibold">Tari replies in</legend>
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              ["auto", "Auto"],
              ["en", "English"],
              ["ko", "한국어"],
              ["ru", "Русский"],
            ] as const
          ).map(([v, label]) => {
            const on = (draft.language ?? "auto") === v;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                lang={v === "ko" ? "ko" : v === "ru" ? "ru" : undefined}
                onClick={() => setDraft({ ...draft, language: v })}
                className={`h-11 rounded-xl border text-[15px] font-medium transition-colors ${on ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-neutral-500">Auto matches the language of your message. Course names stay as in the catalog.</p>
      </fieldset>
    </div>
  );
}

function ProfileForm({ programs, onDone }: { programs: string[]; onDone: () => void }) {
  const [draft, setDraft] = useState<Profile>(() => profileStore.get());
  const signedIn = Boolean(profileStore.get().name);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        profileStore.set({ ...draft, name: draft.name?.trim() || null });
        onDone();
      }}
      className="space-y-5"
    >
      <p className="text-sm text-neutral-600">
        No password. Your name, major and year stay in this browser. Tari uses them to judge whether a course fits you, and you need
        a name to post reviews.
      </p>
      <ProfileFields draft={draft} setDraft={setDraft} programs={programs} />
      <PointsSection draft={draft} setDraft={setDraft} />
      <CustomizeTari />
      <div className="flex items-center justify-between gap-2 pt-1">
        {signedIn ? (
          <button
            type="button"
            onClick={() => {
              profileStore.signOut();
              onDone();
            }}
            className="h-11 rounded-full px-3 text-sm text-neutral-600 underline underline-offset-4 hover:text-black"
          >
            Sign out
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onDone} className="h-11 rounded-full px-4 text-[15px] font-medium hover:bg-neutral-100">
            Cancel
          </button>
          <button type="submit" className="h-11 rounded-full bg-black px-5 text-[15px] font-medium text-white hover:bg-neutral-800">
            Save
          </button>
        </div>
      </div>
    </form>
  );
}

/** Points total, "How points work", and the Tari name unlock (saved with the profile form). */
function PointsSection({ draft, setDraft }: { draft: Profile; setDraft: (p: Profile) => void }) {
  const { total, rewardedReviews, helpfulVotes, forum } = pointsStore.usePoints();
  const mode = sharedMode.useValue();
  const unlocked = total >= UNLOCK_NAME_AT;
  const surname = draft.tariSurname ?? "";
  return (
    <section aria-label="Points" className="rounded-2xl border border-neutral-300 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[15px] font-semibold">Your points</p>
        <p className="text-2xl font-bold tabular-nums">{total}</p>
      </div>
      <p className="mt-0.5 text-xs text-neutral-500">
        {rewardedReviews} useful review{rewardedReviews === 1 ? "" : "s"} · {helpfulVotes} helpful vote{helpfulVotes === 1 ? "" : "s"} from others{forum ? ` · ${forum} from the forum` : ""} ·{" "}
        {mode === "shared" ? "saved to your name on every device" : "demo, stored in this browser"}
      </p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold underline underline-offset-4">How points work</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-700">
          <li>+{REVIEW_POINTS} for a review that passes the AI check and gives specifics (workload, exams, teaching style...). One rewarded review per course.</li>
          <li>+{HELPFUL_POINTS} each time another student marks your review helpful.</li>
          <li>0 for low-effort text like &quot;good course&quot;.</li>
          <li>Forum: +2 per post or reply that passes the AI check, +5 per helpful Dorms / Food / Clubs review, +2 per upvote you receive (max 30 forum points a day).</li>
          <li>Points reward useful information, never a good or bad rating. Honest criticism earns the same as praise.</li>
        </ul>
      </details>
      <div className="mt-4">
        <p className="text-sm font-semibold">Personalize Tari {unlocked ? "(unlocked)" : `at ${UNLOCK_NAME_AT} points`}</p>
        {!unlocked && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-200" role="progressbar" aria-valuemin={0} aria-valuemax={UNLOCK_NAME_AT} aria-valuenow={total}>
            <div className="h-full rounded-full bg-black" style={{ width: `${Math.min(100, (100 * total) / UNLOCK_NAME_AT)}%` }} />
          </div>
        )}
        <label className="mt-2 flex items-center gap-2">
          <input
            value={surname}
            disabled={!unlocked}
            onChange={(e) => setDraft({ ...draft, tariSurname: e.target.value.replace(/[^\p{L} .'-]/gu, "").slice(0, 20) || null })}
            placeholder={unlocked ? "Your surname, e.g. Hyun" : "Locked"}
            aria-label="Surname for Tari"
            className="h-11 min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 text-base hover:border-black disabled:bg-neutral-100 disabled:text-neutral-400"
          />
          <span className="shrink-0 text-[15px] font-semibold">Tari</span>
        </label>
        {unlocked && surname.trim() && <p className="mt-1.5 text-xs text-neutral-600">Tari will introduce itself as &quot;{surname.trim()} Tari&quot;.</p>}
      </div>
    </section>
  );
}
