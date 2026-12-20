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

export const version = z.int().positive().max(2147483647);

export const saveSettingsInput = z.object({ courseId: id, settings, expectedVersion: version });
export const setStatusInput = z.object({ courseId: id, status, expectedVersion: version });
export const deleteCourseInput = z.object({
  courseId: id,
  name: z.string(),
  expectedVersion: version,
});

export const addGroupInput = z.object({ courseId: id });
export const renameGroupInput = z.object({ courseId: id, groupId: id, name: groupName });
export const deleteGroupInput = z.object({ courseId: id, groupId: id });

export const removeTeacherInput = z.object({ courseId: id, membershipId: id });
export const moveStudentsInput = z.object({ courseId: id, students, targetGroupId: id });
export const removeStudentsInput = z.object({ courseId: id, students });

export type Settings = z.infer<typeof settings>;
export type Summary = z.infer<typeof summary>;
export type Course = z.infer<typeof course>;
export type CourseRoster = z.infer<typeof roster>;

export type SaveSettingsInput = z.infer<typeof saveSettingsInput>;
export type SetStatusInput = z.infer<typeof setStatusInput>;
export type DeleteCourseInput = z.infer<typeof deleteCourseInput>;

export type AddGroupInput = z.infer<typeof addGroupInput>;
export type RenameGroupInput = z.infer<typeof renameGroupInput>;
export type DeleteGroupInput = z.infer<typeof deleteGroupInput>;

export type RemoveTeacherInput = z.infer<typeof removeTeacherInput>;
export type MoveStudentsInput = z.infer<typeof moveStudentsInput>;
export type RemoveStudentsInput = z.infer<typeof removeStudentsInput>;

export type VersionResult = { version: number };
export type OkResult = { ok: true };

export type JoinParticipation =
  | { role: "teacher"; groupId?: never }
  | { role: "student"; groupId: bigint };
export type Participation = { role: "owner"; groupId?: never } | JoinParticipation;

export type CourseAccessError = "NOT_FOUND" | "FORBIDDEN";
export type SaveSettingsError = CourseAccessError | "STALE_COURSE";
export type SetStatusError = CourseAccessError | "STALE_COURSE" | "HAS_STUDENTS";
export type DeleteCourseError = CourseAccessError | "NAME_CHANGED" | "STALE_COURSE";

export type AddGroupError = CourseAccessError;
export type RenameGroupError = CourseAccessError | "ROSTER_CHANGED" | "GROUP_EXISTS";
export type DeleteGroupError = CourseAccessError | "ROSTER_CHANGED" | "LAST_GROUP" | "HAS_STUDENTS";

export type RemoveTeacherError = CourseAccessError | "ROSTER_CHANGED";
export type MoveStudentsError = CourseAccessError | "ROSTER_CHANGED";
export type RemoveStudentsError = CourseAccessError | "ROSTER_CHANGED";

export type CourseActions = {
  list: (userId: bigint) => Promise<Summary[]>;
  create: (userId: bigint, input: Settings) => Promise<bigint>;
  get: (userId: bigint, courseId: bigint) => Promise<Course | CourseAccessError>;
  roster: (userId: bigint, courseId: bigint) => Promise<CourseRoster | CourseAccessError>;
  saveSettings: (
    userId: bigint,
    input: SaveSettingsInput,
  ) => Promise<VersionResult | SaveSettingsError>;
  setStatus: (userId: bigint, input: SetStatusInput) => Promise<VersionResult | SetStatusError>;
  deleteCourse: (
    userId: bigint,
    input: DeleteCourseInput,
  ) => Promise<VersionResult | DeleteCourseError>;
  addGroup: (userId: bigint, input: AddGroupInput) => Promise<OkResult | AddGroupError>;
  renameGroup: (userId: bigint, input: RenameGroupInput) => Promise<OkResult | RenameGroupError>;
  deleteGroup: (userId: bigint, input: DeleteGroupInput) => Promise<OkResult | DeleteGroupError>;
  removeTeacher: (
    userId: bigint,
    input: RemoveTeacherInput,
  ) => Promise<OkResult | RemoveTeacherError>;
  moveStudents: (userId: bigint, input: MoveStudentsInput) => Promise<OkResult | MoveStudentsError>;
  removeStudents: (
    userId: bigint,
    input: RemoveStudentsInput,
  ) => Promise<OkResult | RemoveStudentsError>;
};
