import { z } from "zod";
import { requiredText, requiredTrimmedText } from "../text.shared.ts";

const emojis = [
  "📚",
  "💻",
  "🧪",
  "🧮",
  "🎓",
  "📝",
  "💡",
  "🎯",
  "🚀",
  "🛠️",
  "✅",
  "🔥",
  "🐍",
  "🌍",
  "🔬",
  "🎨",
] as const;

export const settings = z.object({
  name: requiredTrimmedText(120),
  description: requiredText(4000),
  emoji: z.enum(emojis),
});

function normalizeGroupNameWhitespace(name: string) {
  return name.trim().replace(/\s+/gu, " ");
}

export const groupName = z.string().transform(normalizeGroupNameWhitespace).pipe(requiredText(30));

export function normalizeGroupName(name: string) {
  return normalizeGroupNameWhitespace(name).toLowerCase();
}

export const activeStatuses = ["draft", "open"] as const;
export type ActiveStatus = (typeof activeStatuses)[number];
export type Settings = z.infer<typeof settings>;

export type JoinParticipation =
  | { role: "teacher"; groupId?: never }
  | { role: "student"; groupId: bigint };
export type Participation = { role: "owner"; groupId?: never } | JoinParticipation;
