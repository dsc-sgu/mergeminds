import { z } from "zod";

const lengthOf = (text: string) => Array.from(text).length;

export const id = z.bigint().positive().max(9223372036854775807n);

function required(limit: number) {
  return z
    .string()
    .refine((v) => v.trim().length > 0, "Заполните поле")
    .refine((v) => lengthOf(v) <= limit, `Не более ${limit} символов`)
    .refine((v) => !v.includes("\0"), "Недопустимый символ");
}

const emojis = [
  ["📚", "книга книги book books"],
  ["💻", "компьютер laptop computer"],
  ["🧪", "пробирка химия test chemistry"],
  ["🧮", "счёты математика math abacus"],
  ["🎓", "выпуск graduation"],
  ["📝", "заметка memo write"],
  ["💡", "идея лампа idea bulb"],
  ["🎯", "цель target"],
  ["🚀", "ракета rocket"],
  ["🛠️", "инструменты tools"],
  ["✅", "галочка check"],
  ["🔥", "огонь fire"],
  ["🐍", "змея python snake"],
  ["🌍", "земля earth"],
  ["🔬", "микроскоп microscope"],
  ["🎨", "искусство art"],
] as const;

export const settings = z.object({
  name: z.string().trim().pipe(required(120)),
  description: required(4000),
  emoji: z.enum(emojis.map(([symbol]) => symbol)),
});
const groupName = z.string().trim().pipe(required(30));

export function normalizeGroupName(name: string) {
  return name.trim().toLowerCase();
}

const status = z.enum(["draft", "open"]);
const role = z.enum(["owner", "teacher", "student"]);

export const summary = z.object({ id, name: z.string(), emoji: z.string(), status, role });
export const course = z.union([
  summary.extend({
    role: z.enum(["owner", "teacher"]),
    version: z.number(),
    description: z.string(),
    hasStudents: z.boolean(),
  }),
  summary.extend({ role: z.literal("student"), status: z.literal("draft") }),
  summary.extend({
    role: z.literal("student"),
    status: z.literal("open"),
    description: z.string(),
  }),
]);
const participant = z.object({ id, fullName: z.string(), email: z.string() });

export const roster = z.object({
  groups: z.array(z.object({ id, name: z.string() })),
  teachers: z.array(participant.extend({ role: z.enum(["owner", "teacher"]) })),
  students: z.array(participant.extend({ groupId: id })),
});
const students = z.array(z.object({ id, groupId: id })).nonempty();
const version = z.int().positive().max(2147483647);

export const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), settings, version }),
  z.object({ action: z.literal("state"), status, version }),
  z.object({ action: z.literal("delete"), name: z.string(), version }),
  z.object({ action: z.literal("addGroup") }),
  z.object({ action: z.literal("renameGroup"), groupId: id, name: groupName }),
  z.object({ action: z.literal("deleteGroup"), groupId: id }),
  z.object({ action: z.literal("removeTeacher"), membershipId: id }),
  z.object({ action: z.literal("move"), students, target: id }),
  z.object({ action: z.literal("remove"), students }),
]);

export type Change = z.infer<typeof change>;
export type Settings = z.infer<typeof settings>;
export type Summary = z.infer<typeof summary>;
export type Course = z.infer<typeof course>;
export type CourseRoster = z.infer<typeof roster>;

export type JoinParticipation =
  | { role: "teacher"; groupId?: never }
  | { role: "student"; groupId: bigint };
export type Participation = { role: "owner"; groupId?: never } | JoinParticipation;

export type Failure =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "STALE_COURSE"
  | "NAME_CHANGED"
  | "HAS_STUDENTS"
  | "GROUP_EXISTS"
  | "LAST_GROUP"
  | "ROSTER_CHANGED";
export type CourseActions = {
  list: (userId: bigint) => Promise<Summary[]>;
  create: (userId: bigint, input: Settings) => Promise<bigint>;
  get: (userId: bigint, courseId: bigint) => Promise<Course | Failure>;
  roster: (userId: bigint, courseId: bigint) => Promise<CourseRoster | Failure>;
  change: (
    userId: bigint,
    courseId: bigint,
    input: Change,
  ) => Promise<{ version?: number } | Failure>;
};
