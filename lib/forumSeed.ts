// Sample posts so the forum isn't empty on demo day. All shown with a "Sample post" label.
// Places and clubs here are invented examples, not real businesses.
import type { BoardId, ForumPost, ForumReply } from "./forumTypes";

type SeedPost = Omit<ForumPost, "votes" | "replyCount" | "isSample" | "createdAt"> & { baseVotes: number; daysAgo: number };
type SeedReply = Omit<ForumReply, "votes" | "isSample" | "createdAt"> & { baseVotes: number; daysAgo: number };

const p = (board: BoardId, id: string, x: Omit<SeedPost, "board" | "id">): SeedPost => ({ board, id: `s_${id}`, ...x });

export const SEED_POSTS: SeedPost[] = [
  // ---- Campus Life Q&A
  p("qa", "qa1", { title: "How do I get an alien registration card (ARC) after arriving?", text: "I just arrived for the spring semester. Where do I start with the ARC and how long does it take? Do I need anything from the international office first?", tags: ["visa"], authorName: "Aziz (sample)", baseVotes: 9, daysAgo: 6, solved: true, acceptedReplyId: "s_qa1r1" }),
  p("qa", "qa2", { title: "Can I drop a course after the registration period?", text: "I registered for 21 credits and it feels like too much. Is there a correction period where I can drop one class without a penalty?", tags: ["registration"], authorName: "Mira (sample)", baseVotes: 7, daysAgo: 4 }),
  p("qa", "qa3", { title: "Cheapest way to get a phone number as a student?", text: "Prepaid SIM at the airport was expensive. Which option do most international students use here?", tags: ["phone"], authorName: "Lucas (sample)", baseVotes: 5, daysAgo: 9, solved: true, acceptedReplyId: "s_qa3r1" }),
  p("qa", "qa4", { title: "Is there a quiet place to study after 10 pm?", text: "The library closes before I finish. Any 24h study rooms on campus or nearby?", tags: ["events"], authorName: "Dana (sample)", baseVotes: 6, daysAgo: 2 }),
  p("qa", "qa5", { title: "Part-time job rules on a D-2 visa?", text: "How many hours per week can I work during the semester, and do I need permission first?", tags: ["jobs", "visa"], authorName: "Ilya (sample)", baseVotes: 11, daysAgo: 12 }),
  p("qa", "qa6", { title: "Which GE courses are light if I have a part-time job?", text: "Looking for General Education courses with a manageable workload. Afternoons are best for me.", tags: ["registration"], authorName: "Sun (sample)", baseVotes: 4, daysAgo: 1 }),

  // ---- Dorms
  p("dorms", "d1", { title: "Global House A: clean and quiet, strict curfew", topic: "Global House A (sample)", rating: 4, text: "Rooms are cleaned weekly and the floor is quiet after 11. Curfew is strictly checked with the card reader, so plan late nights. Wifi is fast, the shared kitchen gets busy around 7 pm.", tags: ["clean", "quiet", "strict rules", "good wifi"], authorName: "Nora (sample)", baseVotes: 8, daysAgo: 5 }),
  p("dorms", "d2", { title: "East Hall: cheap but far from the S buildings", topic: "East Hall (sample)", rating: 3, text: "Cheapest option I found. It's a 15 minute walk to the S buildings, which hurts for 9 am classes. Laundry machines are often full on Sundays.", tags: ["far from class", "laundry"], authorName: "Tomas (sample)", baseVotes: 6, daysAgo: 8 }),
  p("dorms", "d3", { title: "Global House B: good kitchen, thin walls", topic: "Global House B (sample)", rating: 3, text: "Big shared kitchen with two rice cookers. Walls are thin, so earplugs help. Staff answer fast when something breaks.", tags: ["kitchen", "noisy"], authorName: "Yuna (sample)", baseVotes: 4, daysAgo: 11 }),
  p("dorms", "d4", { title: "Off-campus one-room near the west gate", topic: "One-room near west gate (sample)", rating: 4, text: "More freedom than the dorm and about the same price if you share utilities. Ask for the deposit terms in writing.", tags: ["quiet"], authorName: "Kamal (sample)", baseVotes: 5, daysAgo: 15 }),
  p("dorms", "d5", { title: "Laundry tip for Global House A", topic: "Global House A (sample)", rating: 4, text: "The machines on floor 2 are free before 8 am. Bring your own detergent, the vending one is pricey.", tags: ["laundry"], authorName: "Ece (sample)", baseVotes: 3, daysAgo: 3 }),

  // ---- Food
  p("food", "f1", { title: "Student cafeteria lunch set: best value on campus", topic: "Main cafeteria (sample)", rating: 4, text: "Rice, soup and three side dishes for a student price. Gets crowded 12:00-12:30, come at 11:40. One vegetarian option most days.", tags: ["cheap", "big portions", "vegetarian options"], authorName: "Hana (sample)", baseVotes: 10, daysAgo: 3 }),
  p("food", "f2", { title: "Kimbap corner by the west gate", topic: "Kimbap corner (sample)", rating: 5, text: "Fast, cheap and open until late. Perfect between back-to-back classes. Tuna kimbap is the favorite.", tags: ["cheap", "fast", "late night"], authorName: "Pavel (sample)", baseVotes: 7, daysAgo: 6 }),
  p("food", "f3", { title: "Halal-friendly place near the station", topic: "Station grill (sample)", rating: 4, text: "Clearly marked halal menu, staff speak some English. A bit pricier but big portions.", tags: ["halal options", "big portions"], authorName: "Amina (sample)", baseVotes: 9, daysAgo: 10 }),
  p("food", "f4", { title: "Quiet cafe for studying", topic: "Corner cafe (sample)", rating: 4, text: "Plugs at most tables and nobody rushes you. Coffee is average, the space is the reason to go.", tags: ["study friendly"], authorName: "Leo (sample)", baseVotes: 5, daysAgo: 7 }),
  p("food", "f5", { title: "Dorm cafeteria dinner: skip on Fridays", topic: "Dorm cafeteria (sample)", rating: 2, text: "Monday to Thursday is fine, Friday dinner runs out early and the leftovers are cold. Check the weekly menu board.", tags: ["cheap"], authorName: "Mei (sample)", baseVotes: 4, daysAgo: 2 }),

  // ---- Clubs
  p("clubs", "c1", { title: "International Students Club: great for your first semester", topic: "International Students Club (sample)", rating: 5, text: "Weekly meetups, a buddy program and trips in May. Very beginner friendly, you can join any time.", tags: ["international", "beginner friendly", "lots of events"], authorName: "Sara (sample)", baseVotes: 9, daysAgo: 4 }),
  p("clubs", "c2", { title: "Coding club: hackathons but a big time commitment", topic: "Code Lab (sample)", rating: 4, text: "Two sessions a week plus a hackathon each semester. You learn a lot, but it eats your weekends before deadlines.", tags: ["tech", "time heavy"], authorName: "Daniyar (sample)", baseVotes: 6, daysAgo: 9 }),
  p("clubs", "c3", { title: "Futsal club: relaxed, play every Wednesday", topic: "Futsal club (sample)", rating: 4, text: "No tryouts, just show up Wednesday evening. Mixed levels, good way to meet Korean students.", tags: ["sports", "beginner friendly"], authorName: "Omar (sample)", baseVotes: 5, daysAgo: 6 }),
  p("clubs", "c4", { title: "K-POP dance crew: fun, but practice is intense", topic: "K-POP dance crew (sample)", rating: 4, text: "Three practices a week before the festival. Amazing performance at the end, but plan your assignments early.", tags: ["music", "time heavy", "lots of events"], authorName: "Mina (sample)", baseVotes: 7, daysAgo: 13 }),
  p("clubs", "c5", { title: "Photography club", topic: "Photo club (sample)", rating: 3, text: "Nice people and monthly photo walks, but meetings are mostly in Korean. Bring a friend who can translate.", tags: ["beginner friendly"], authorName: "Jonas (sample)", baseVotes: 3, daysAgo: 16 }),
];

export const SEED_REPLIES: SeedReply[] = [
  { id: "s_qa1r1", postId: "s_qa1", text: "Book an appointment at the immigration office online first, then bring your passport, admission certificate, a photo and proof of address. The international office gives you the certificate. Mine took about 3 weeks.", authorName: "Hana (sample)", baseVotes: 6, daysAgo: 5 },
  { id: "s_qa1r2", postId: "s_qa1", text: "Do it early, appointments fill up in March.", authorName: "Pavel (sample)", baseVotes: 2, daysAgo: 5 },
  { id: "s_qa2r1", postId: "s_qa2", text: "There is a correction period in the first week. Check the registration notes in the portal, the dates are there.", authorName: "Kamal (sample)", baseVotes: 3, daysAgo: 3 },
  { id: "s_qa3r1", postId: "s_qa3", text: "Most of us use a budget prepaid plan bought online once you have your ARC. Before the ARC, a short tourist SIM works.", authorName: "Mei (sample)", baseVotes: 4, daysAgo: 8 },
  { id: "s_qa4r1", postId: "s_qa4", text: "The corner cafe near the station stays open late and has plugs (see the Food board).", authorName: "Leo (sample)", baseVotes: 2, daysAgo: 1 },
  { id: "s_qa5r1", postId: "s_qa5", text: "You need permission from immigration and the international office first. The weekly hour limit depends on your Korean level, so ask the office.", authorName: "Aziz (sample)", baseVotes: 5, daysAgo: 11 },
];

const iso = (daysAgo: number) => new Date(Date.UTC(2026, 11, 4) - daysAgo * 86_400_000).toISOString();

export function seedPosts(): ForumPost[] {
  return SEED_POSTS.map(({ baseVotes, daysAgo, ...x }) => ({
    ...x,
    votes: baseVotes,
    createdAt: iso(daysAgo),
    isSample: true,
    replyCount: SEED_REPLIES.filter((r) => r.postId === x.id).length,
  }));
}
export function seedReplies(): ForumReply[] {
  return SEED_REPLIES.map(({ baseVotes, daysAgo, ...x }) => ({ ...x, votes: baseVotes, createdAt: iso(daysAgo), isSample: true }));
}
