import { z } from "zod";

const lengthOf = (text: string) => Array.from(text).length;

function required(limit: number) {
  return z
    .string()
    .refine((v) => v.trim().length > 0, "Заполните поле")
    .refine((v) => lengthOf(v) <= limit, `Не более ${limit} символов`)
    .refine((v) => !v.includes("\0"), "Недопустимый символ");
}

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
  name: z.string().trim().pipe(required(120)),
  description: required(4000),
  emoji: z.enum(emojis),
});
export const groupName = z.string().trim().pipe(required(30));

export function normalizeGroupName(name: string) {
  return name.trim().toLowerCase();
}

export const activeStatuses = ["draft", "open"] as const;
export type ActiveStatus = (typeof activeStatuses)[number];
export type Settings = z.infer<typeof settings>;

export type JoinParticipation =
  | { role: "teacher"; groupId?: never }
  | { role: "student"; groupId: bigint };
export type Participation = { role: "owner"; groupId?: never } | JoinParticipation;
