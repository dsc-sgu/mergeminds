export const GENERATE_PATH = "/__mm_devtools/generate";
export const MAX_STUDENTS = 500;

export const operations = [
  "roster",
  "get",
  "saveSettings",
  "setStatus",
  "deleteCourse",
  "moveStudents",
  "removeStudents",
  "addGroup",
  "renameGroup",
  "deleteGroup",
] as const;

export type Operation = (typeof operations)[number];

export function parseId(value: string | null) {
  if (!value || !/^[1-9]\d{0,18}$/.test(value)) {
    return null;
  }

  const id = BigInt(value);

  return id <= 9223372036854775807n ? id : null;
}

export function courseFromPath(path: string) {
  return parseId(/^\/courses\/([^/]+)(?:\/|$)/.exec(path)?.[1] ?? null);
}
