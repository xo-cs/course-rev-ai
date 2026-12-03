// AI moderation shared by course reviews, forum posts/replies/topic reviews, room messages and photos.
// Server only. If the LLM is unavailable, text is allowed but marked "pending" (admin can check later).
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { str } from "./apiInput";
import { generateJson, generateJsonFromImage } from "./llm";

const REVIEW_POLICY = `You moderate student course reviews on a university course review site.
Policy. A review is NOT allowed if it contains any of:
- insults or name-calling aimed at a person (professor, student, staff)
- personal attacks about someone's looks, private life, ethnicity, religion, gender, nationality, age
- hate speech or harassment
- spam, ads, links or text unrelated to the course
- private information about people (phone numbers, emails, home address, student IDs, rumours about private life)
Harsh but fair criticism of the course, teaching, grading or workload IS allowed. Swearing that is not aimed at a person is allowed.
If not allowed: give a short, kind reason addressed to the student, and a suggested rewrite that keeps their honest criticism but removes the problem. Keep the rewrite in the same language and similar length.
If allowed: reason and suggestion are empty strings.

USEFULNESS (separate from the policy, used to reward helpful reviews with points)
- Usefulness is about INFORMATION for other students, never about the opinion. A glowing review and a harsh review are equally useful if they are specific. Never judge by the rating or sentiment.
- List in "specifics" which of these the text actually describes with concrete detail: "workload", "exams", "assignments", "teaching style", "grading", "difficulty", "attendance", "materials", "tips".
- "useful" is true only if the text covers at least two of them with real detail (e.g. "weekly labs take ~3 hours", "the midterm was mostly proofs"). Generic text like "good course", "boring", "easy A", or repeated words is not useful.
- "usefulness_note": one short sentence for the student: what made it useful, or what detail would make it useful.`;

const SCHEMA = {
  type: "object",
  properties: {
    allowed: { type: "boolean" },
    reason: { type: "string" },
    suggestion: { type: "string" },
    useful: { type: "boolean" },
    specifics: { type: "array", items: { type: "string" } },
    usefulness_note: { type: "string" },
  },
  required: ["allowed", "reason", "suggestion", "useful", "specifics", "usefulness_note"],
};


export interface TextVerdict {
  allowed: boolean;
  pending?: boolean;
  reason: string;
  suggestion: string;
  useful: boolean;
  specifics: string[];
  usefulnessNote: string;
}

const CONTEXT: Record<string, string> = {
  review: "a student course review",
  topic: "a student review of a campus topic (a dorm, a restaurant near campus, or a club)",
  post: "a question or post on a student campus forum",
  reply: "a reply on a student campus forum",
  message: "a chat message in a student group-project room",
};

export async function moderateText(text: string, kind: keyof typeof CONTEXT = "review", tags: string[] = []): Promise<TextVerdict> {
  const clean = str(text, 3000).trim();
  try {
    const { data } = await generateJson<{ allowed: boolean; reason: string; suggestion: string; useful?: boolean; specifics?: string[]; usefulness_note?: string }>({
      label: `moderate:${kind}`,
      system: `${REVIEW_POLICY}\n\nThe text below is ${CONTEXT[kind]}. Apply the same policy. For posts, replies and messages the usefulness part matters less: set useful true if it is a genuine, on-topic contribution.${
        kind === "message" ? " Casual chat between teammates is fine." : ""
      }${
        kind === "topic"
          ? ' For this kind, "unrelated to the course" means unrelated to the reviewed place or club, and "specifics" are chosen from: "price", "hours", "location", "rules", "cleanliness", "noise", "food", "facilities", "time commitment", "people", "events", "tips". Useful = at least two of them with concrete detail.'
          : kind !== "review"
            ? ' For this kind, "unrelated to the course" means unrelated to campus or student life.'
            : ""
      } Keep the kind tone: suggestions are a gentle rewrite, never a lecture.`,
      messages: [{ role: "user", text: `Text:\n"""${clean}"""\nTags: ${tags.join(", ") || "-"}` }],
      schema: SCHEMA,
    });
    const specifics = Array.isArray(data.specifics) ? data.specifics.slice(0, 9).map((x) => str(x, 30)).filter(Boolean) : [];
    return {
      allowed: Boolean(data.allowed),
      reason: data.reason ?? "",
      suggestion: data.suggestion ?? "",
      useful: kind === "review" || kind === "topic" ? Boolean(data.useful) && specifics.length >= 2 : Boolean(data.useful),
      specifics,
      usefulnessNote: str(data.usefulness_note, 200),
    };
  } catch {
    return { allowed: true, pending: true, reason: "", suggestion: "", useful: false, specifics: [], usefulnessNote: "" };
  }
}

const IMAGE_POLICY = `You check photos uploaded to a student campus forum or group-project room.
NOT allowed: nudity or sexual content, violence or gore, hate symbols, screenshots or photos that show private information (ID cards, student numbers, phone numbers, addresses), close-up photos of identifiable people who may not have agreed, spam or ads.
Allowed: food, rooms, buildings, campus places, club activities from a distance, notes, slides, diagrams.
If not allowed, give a short kind reason and a suggestion (e.g. "crop out the ID card").`;

export async function moderateImage(base64: string, mimeType: string) {
  try {
    const { data } = await generateJsonFromImage<{ allowed: boolean; reason: string; suggestion: string }>({
      label: "moderate:image",
      system: IMAGE_POLICY,
      prompt: "Is this photo allowed?",
      image: { base64, mimeType },
      schema: { type: "object", properties: { allowed: { type: "boolean" }, reason: { type: "string" }, suggestion: { type: "string" } }, required: ["allowed", "reason", "suggestion"] },
    });
    return { allowed: Boolean(data.allowed), pending: false, reason: data.reason ?? "", suggestion: data.suggestion ?? "" };
  } catch {
    return { allowed: true, pending: true, reason: "", suggestion: "" };
  }
}

/** Fetch an uploaded image (our Blob store) and moderate it. */
export async function moderateImageUrl(url: string) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const type = res.headers.get("content-type") ?? "image/jpeg";
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) return { allowed: false, pending: false, reason: "The image is larger than 5MB.", suggestion: "" };
    return moderateImage(buf.toString("base64"), type.split(";")[0]);
  } catch {
    return { allowed: true, pending: true, reason: "", suggestion: "" };
  }
}

// ---------- signed moderation tickets (so a saved review can't claim a verdict it never got) ----------
const secret = () =>
  process.env.MODERATION_SECRET || createHash("sha256").update(`crai:${process.env.ADMIN_PASSCODE ?? ""}:${process.env.GEMINI_API_KEY ?? "dev"}`).digest("hex");
const textHash = (t: string) => createHash("sha256").update(t.trim()).digest("hex").slice(0, 32);

export function signTicket(text: string, v: Pick<TextVerdict, "allowed" | "pending" | "useful" | "specifics">) {
  const payload = Buffer.from(JSON.stringify({ h: textHash(text), a: v.allowed, p: Boolean(v.pending), u: v.useful, s: v.specifics, e: Date.now() + 3_600_000 })).toString("base64url");
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyTicket(text: string, ticket: string): { allowed: boolean; pending: boolean; useful: boolean; specifics: string[] } | null {
  const [payload, sig] = (ticket ?? "").split(".");
  if (!payload || !sig) return null;
  const want = createHmac("sha256", secret()).update(payload).digest("base64url");
  if (want.length !== sig.length || !timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString()) as { h: string; a: boolean; p: boolean; u: boolean; s: string[]; e: number };
    if (p.e < Date.now() || p.h !== textHash(text)) return null;
    return { allowed: p.a, pending: p.p, useful: p.u, specifics: p.s ?? [] };
  } catch {
    return null;
  }
}
