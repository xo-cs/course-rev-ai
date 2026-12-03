// Campus forum: types shared by the browser and the server.
import { courseHref } from "./courseUtils";
import type { TraceStep } from "./trace";

export type BoardId = "qa" | "dorms" | "food" | "clubs";

export interface Board {
  id: BoardId;
  name: string;
  /** Korean name shown next to the English one. */
  ko?: string;
  /** qa = questions with replies; topic = reviews with a 1-5 rating and optional photo. */
  kind: "qa" | "topic";
  blurb: string;
  /** Label for the thing being reviewed on topic boards. */
  topicLabel?: string;
}

export const BOARDS: Board[] = [
  { id: "qa", name: "Campus Life Q&A", kind: "qa", blurb: "Ask anything about campus life. Mention @Tari for an answer from our data." },
  { id: "dorms", name: "Dorms", ko: "기숙사", kind: "topic", blurb: "Rooms, rules, laundry, curfew: rate and review the dorms.", topicLabel: "Dorm or building" },
  { id: "food", name: "Food", ko: "맛집", kind: "topic", blurb: "Cafeterias and places near campus, rated by students.", topicLabel: "Place" },
  { id: "clubs", name: "Clubs", ko: "동아리", kind: "topic", blurb: "What clubs are really like: time, people, events.", topicLabel: "Club" },
];
export const boardOf = (id: string) => BOARDS.find((b) => b.id === id);

export interface ForumPost {
  id: string;
  board: BoardId;
  title: string;
  text: string;
  tags: string[];
  /** Topic boards: what is reviewed (dorm, place, club) and the 1-5 rating. */
  topic?: string;
  rating?: number;
  photo?: string;
  authorName: string;
  createdAt: string;
  votes: number;
  replyCount: number;
  solved?: boolean;
  acceptedReplyId?: string;
  isSample?: boolean;
  /** Waiting for the AI check (only the author sees it). */
  pending?: boolean;
  /** Tari already answered in this thread (answers once). */
  tariAnswered?: boolean;
  /** Filled for the viewer. */
  mine?: boolean;
  votedByMe?: boolean;
}

export interface ForumReply {
  id: string;
  postId: string;
  text: string;
  authorName: string;
  createdAt: string;
  votes: number;
  isTari?: boolean;
  /** Tari's agent steps. */
  trace?: TraceStep[];
  /** Tari's sources: forum posts and courses it used. */
  sources?: { kind: "post" | "course" | "notes"; id: string; label: string }[];
  isSample?: boolean;
  pending?: boolean;
  mine?: boolean;
  votedByMe?: boolean;
}

export const TARI_MENTION = /(^|\s)@(tari|타리|тари)(?=$|[\s.,!?:;])/iu;
export const FORUM_TAGS: Record<BoardId, string[]> = {
  qa: ["registration", "visa", "housing", "transport", "banking", "phone", "health", "jobs", "language", "events"],
  dorms: ["clean", "quiet", "noisy", "strict rules", "good wifi", "far from class", "laundry", "kitchen"],
  food: ["cheap", "big portions", "vegetarian options", "halal options", "fast", "late night", "study friendly"],
  clubs: ["beginner friendly", "lots of events", "time heavy", "international", "sports", "music", "tech"],
};

export const sourceHref = (s: NonNullable<ForumReply["sources"]>[number]) => (s.kind === "post" ? `/forum/${s.id}` : s.kind === "course" ? courseHref(s.id) : null);
