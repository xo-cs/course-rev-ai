"use client";

// Browser side of project rooms: the draft handed over by the chat scheduler, and my timetable.
import type { FreeSlot, Teammate } from "./groupSchedule";
import { createLocalStore } from "./localStore";
import { myCoursesStore } from "./myCoursesStore";

/** "Open project room with this time" in the chat: the slot and team, picked up by /projects. */
export const roomDraft = createLocalStore<{ slot: FreeSlot; team: Teammate[] } | null>("crai.room.draft.v1", null);

/** My classes from My Courses, in the scheduler's format. */
export const myClasses = (): Teammate["classes"] => myCoursesStore.getAll().map((m) => ({ courseId: m.courseId, name: m.name, section: m.section, slots: m.slots, room: m.room }));
