"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { celebratePoints, signedInName, uploadFile } from "@/lib/forumClient";
import { FORUM_TAGS, TARI_MENTION, type Board, type ForumPost } from "@/lib/forumTypes";
import { api } from "@/lib/shared";
import { BlockedNote, StarInput } from "./bits";

export function PostComposer({
  board,
  open,
  onClose,
  onPosted,
  files,
  fileAccess,
  needSignIn,
}: {
  board: Board;
  open: boolean;
  onClose: () => void;
  onPosted: (p: ForumPost) => void;
  files: boolean;
  fileAccess: "public" | "private";
  needSignIn: () => void;
}) {
  const topic = board.kind === "topic";
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [place, setPlace] = useState("");
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [photo, setPhoto] = useState<{ url: string; name: string; preview: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState<{ reason: string; suggestion?: string } | null>(null);
  const draftId = useRef("");

  const reset = () => {
    setTitle("");
    setText("");
    setPlace("");
    setRating(0);
    setTags([]);
    setPhoto(null);
    setError("");
    setBlocked(null);
    draftId.current = "";
  };

  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    if (!signedInName()) return needSignIn();
    setError("");
    setUploading(true);
    if (!draftId.current) draftId.current = `d${Math.random().toString(36).slice(2, 10)}`;
    try {
      // The stored file is private: preview the local copy, never the blob URL.
      setPhoto({ url: await uploadFile(`forum/${draftId.current}`, f, { imagesOnly: true, access: fileAccess }), name: f.name, preview: URL.createObjectURL(f) });
    } catch (e) {
      setError((e as Error).message || "Upload failed. Try again.");
    }
    setUploading(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!signedInName()) return needSignIn();
    setError("");
    setBlocked(null);
    if (title.trim().length < 5) return setError("Add a title (at least 5 characters).");
    if (topic && !place.trim()) return setError(`Add the ${board.topicLabel?.toLowerCase()}.`);
    if (topic && !rating) return setError("Pick a 1-5 rating.");
    if (text.trim().length < (topic ? 30 : 10)) return setError(topic ? "Write at least 30 characters so others learn something." : "Add a few more words to your question.");
    setBusy(true);
    const { ok, status, data } = await api<{ post?: ForumPost; awarded?: number; error?: string; suggestion?: string }>("/api/forum", {
      body: { board: board.id, title, text, tags, topic: place, rating, photo: photo?.url },
    });
    setBusy(false);
    if (!ok || !data.post) {
      if (status === 422) setBlocked({ reason: data.error ?? "", suggestion: data.suggestion });
      else setError(data.error ?? "Couldn't post right now. Try again.");
      return;
    }
    onPosted(data.post);
    celebratePoints(data.awarded ?? 0, topic && (data.awarded ?? 0) >= 5 ? "a helpful review" : "your post");
    reset();
    onClose();
  }

  const field = "w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[15px] outline-none focus:border-black";
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={topic ? `Review for ${board.name}` : "Ask the campus"}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-neutral-500">Checked by AI before it shows. Points never depend on your rating.</p>
          <button type="submit" form="forum-compose" disabled={busy || uploading} className="h-11 shrink-0 rounded-full bg-black px-5 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Checking…" : "Post"}
          </button>
        </div>
      }
    >
      <form id="forum-compose" onSubmit={submit} className="space-y-4" noValidate>
        {blocked && <BlockedNote reason={blocked.reason} suggestion={blocked.suggestion} onUse={blocked.suggestion ? () => setText(blocked.suggestion!) : undefined} />}
        {topic && (
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">{board.topicLabel}</span>
            <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={80} className={field} placeholder={board.id === "food" ? "e.g. Main cafeteria" : board.id === "dorms" ? "e.g. Global House A" : "e.g. Futsal club"} />
          </label>
        )}
        {topic && (
          <div>
            <span className="mb-1 block text-sm font-semibold">Rating</span>
            <StarInput value={rating} onChange={setRating} />
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={field} placeholder={topic ? "One line summary" : "What do you want to know?"} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">{topic ? "Your review" : "Details"}</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={5} className={field} placeholder={topic ? "Concrete details help most: prices, rules, times, what to watch out for." : "Add details. Mention @Tari to get an answer from our data."} />
          {!topic && (
            <span className="mt-1 flex items-center justify-between text-xs text-neutral-500">
              <span>{TARI_MENTION.test(text) ? "Tari will answer once your post is up." : "Tip: add @Tari and Tari answers in the thread."}</span>
              {!TARI_MENTION.test(text) && (
                <button type="button" onClick={() => setText((t) => `${t.trimEnd()} @Tari`.trimStart())} className="font-semibold text-black underline underline-offset-4">
                  Add @Tari
                </button>
              )}
            </span>
          )}
        </label>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Tags</legend>
          <div className="flex flex-wrap gap-1.5">
            {FORUM_TAGS[board.id].map((t) => {
              const on = tags.includes(t);
              return (
                <button key={t} type="button" aria-pressed={on} onClick={() => setTags((x) => (on ? x.filter((y) => y !== t) : x.length < 5 ? [...x, t] : x))} className={`h-9 rounded-full border px-3 text-sm ${on ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"}`}>
                  {t}
                </button>
              );
            })}
          </div>
        </fieldset>
        {topic && files && (
          <div>
            <span className="mb-1 block text-sm font-semibold">Photo (optional)</span>
            {photo ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.preview} alt="" className="size-16 rounded-lg border border-neutral-300 object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm">{photo.name}</span>
                <button type="button" onClick={() => setPhoto(null)} className="text-sm underline underline-offset-4">
                  Remove
                </button>
              </div>
            ) : (
              <label className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-neutral-400 text-sm hover:border-black">
                {uploading ? "Uploading…" : "Add a photo (JPG, PNG, WebP · max 5MB)"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={uploading} onChange={(e) => void pickPhoto(e.target.files?.[0])} />
              </label>
            )}
            <p className="mt-1 text-xs text-neutral-500">Photos are checked too. No faces up close, no ID cards or personal details.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
