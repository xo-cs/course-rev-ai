// Tari's moods (plain module so server components can import the list).
export const TARI_MOODS = ["idle", "thinking", "happy", "worried", "relieved", "celebrating", "proud", "sleepy", "sad"] as const;
export type TariMood = (typeof TARI_MOODS)[number];
