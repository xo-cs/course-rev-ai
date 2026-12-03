// Tari in a project room. Meeting questions are solved in code from the members' timetables:
//   read_timetables → find_common_free_slots → rank_slots → explain_slots → check_slot (validator).
// Other questions: read_chat → write_answer (LLM, grounded in the room).
import "server-only";
import { tracer } from "./agent";
import { commonFreeSlots, suggestSlots, type FreeSlot, type Teammate } from "./groupSchedule";
import { generateJson } from "./llm";
import { toTeammate } from "./rooms";
import { MEETING_ASK, type Room, type RoomMessage } from "./roomTypes";
import { toMinutes } from "./schedule";
import type { ChatEvent } from "./tokens";
import type { TraceStep } from "./trace";

const first = (n: string) => n.replace(/\s*\(sample\)$/, "");

/** Validator: nobody has a class during the first hour of the slot. */
function clashes(slot: FreeSlot, people: Teammate[]) {
  const a = toMinutes(slot.start);
  const b = Math.min(a + 60, toMinutes(slot.end));
  return people.filter((p) => p.classes.some((c) => c.slots.some((s) => s.day === slot.day && toMinutes(s.start) < b && a < toMinutes(s.end)))).map((p) => p.name);
}

export async function runRoomTari(room: Room, ask: RoomMessage, recent: RoomMessage[], send: (e: ChatEvent) => void) {
  const steps: TraceStep[] = [];
  const step = tracer((e) => {
    if (e.t === "step") {
      const i = steps.findIndex((s) => s.id === e.step.id);
      if (i >= 0) steps[i] = e.step;
      else steps.push(e.step);
    }
    send(e);
  });
  const question = ask.text.replace(/@(tari|타리|тари)(?=$|[\s.,!?:;])/giu, "").trim();

  if (MEETING_ASK.test(question)) {
    const people = await step("read_timetables", room.members.map((m) => first(m.name)).join(", "), () => room.members.map(toTeammate), (p) => ({ result: `${p.length} people · ${p.reduce((n, x) => n + x.classes.length, 0)} classes` }));
    const empty = people.filter((p) => !p.classes.length).map((p) => first(p.name));
    const free = await step("find_common_free_slots", "Mon–Fri 09:00–20:00 · ≥ 60 min", () => commonFreeSlots(people, 60), (f) => ({ result: `${f.length} window${f.length === 1 ? "" : "s"} where nobody has class`, status: f.length ? "ok" : "fail" }));
    const exclude = room.meeting && /another|other|different|new|change|다른|другое|другое/i.test(question) ? [{ day: room.meeting.slot.day, start: room.meeting.slot.start }] : [];
    const top = await step("rank_slots", exclude.length ? `excluding ${exclude[0].day} ${exclude[0].start}` : "prefer 11:00–18:00, near classes", () => suggestSlots(people, { exclude, limit: 3 }), (t) => ({ result: t.length ? `top ${t.length}` : "nothing left" }));
    await step("explain_slots", "timetables + buildings", () => top, (t) => ({ result: `${t.reduce((n, s) => n + (s.reasons?.length ?? 0), 0)} reasons from real classes` }));
    const bad = await step("check_slot", top[0] ? `${top[0].day} ${top[0].start}` : "–", () => (top[0] ? clashes(top[0], people) : []), (c) => (c.length ? { result: `clash for ${c.join(", ")}`, status: "fail" } : { result: "nobody has class then" }));
    if (!top.length || bad.length) {
      return { text: free.length ? "Every other time clashes with someone's class. Try meeting online in the evening, or ask one member to skip." : "There is no weekday hour when everyone is free. Try an online meeting after 20:00.", trace: steps };
    }
    const note = empty.length ? ` (${empty.join(", ")} ${empty.length > 1 ? "have" : "has"} no classes in My Courses yet, so I counted them as free.)` : "";
    return { text: `${exclude.length ? "Here are other times" : "Here are the best times"} when everyone is free. Tap one to make it the team meeting.${note}`, slots: top, trace: steps };
  }

  const chat = await step("read_chat", `last ${recent.length} messages`, () => recent.filter((m) => !m.system).slice(-15), (c) => ({ result: `${c.length} messages` }));
  const context = [
    `Project room "${room.name}" for the course "${room.course || "not set"}". Ends ${room.endDate}. Members: ${room.members.map((m) => first(m.name)).join(", ")}.`,
    room.meeting ? `Team meeting: ${room.meeting.slot.day} ${room.meeting.slot.start}.` : "No team meeting set yet.",
    `Recent chat:\n${chat.map((m) => `${m.authorName}: ${m.text}`).join("\n")}`,
    `Question for Tari from ${ask.authorName}: ${question}`,
  ].join("\n\n");
  const out = await step(
    "write_answer",
    "room context",
    async () =>
      (
        await generateJson<{ answer: string }>({
          label: "room:tari",
          system:
            "You are Tari, a friendly study buddy inside a student group-project room. Answer briefly (1-4 sentences) using only the room context. You can help split tasks, summarise the chat, or plan. For meeting times, tell them to ask '@Tari find a meeting time'. Never invent deadlines or facts. Reply in the language of the question.",
          messages: [{ role: "user", text: context }],
          schema: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"] },
        })
      ).data,
    (r) => ({ result: `${r.answer.split(/\s+/).length} words` }),
  );
  return { text: out.answer.trim(), trace: steps };
}
