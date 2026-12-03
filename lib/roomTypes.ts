// Project rooms: types shared by the browser and the server.
import type { FreeSlot, Teammate } from "./groupSchedule";
import type { TraceStep } from "./trace";

export interface RoomMember {
  name: string;
  /** Sample teammates (from the scheduler) have no key and can't chat. */
  sample?: boolean;
  classes: Teammate["classes"];
  joinedAt: string;
}

export interface RoomMeeting {
  slot: FreeSlot;
  reasons: string[];
  setBy: string;
  at: string;
}

export interface Room {
  code: string;
  name: string;
  course: string;
  /** YYYY-MM-DD: the room closes after this day. */
  endDate: string;
  createdAt: string;
  members: RoomMember[];
  status: "active" | "archived";
  archivedAt?: string;
  /** Files are deleted 7 days after archiving. */
  filesDeleteAt?: string;
  filesDeleted?: boolean;
  meeting?: RoomMeeting;
}

export interface RoomMessage {
  id: string;
  at: string;
  authorName: string;
  text: string;
  isTari?: boolean;
  trace?: TraceStep[];
  /** Tari's meeting suggestions (with reasons), "Set as meeting" in the UI. */
  slots?: FreeSlot[];
  system?: boolean;
  mine?: boolean;
}

export interface RoomFile {
  id: string;
  url: string;
  name: string;
  size: number;
  type: string;
  byName: string;
  at: string;
}

export const FILE_KEEP_DAYS = 7;
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
export const ROOM_TARI = /(^|\s)@(tari|타리|тари)(?=$|[\s.,!?:;])/iu;
export const MEETING_ASK = /meet|meeting|time|slot|when|schedule|resched|another|회의|시간|모임|встреч|время/i;
