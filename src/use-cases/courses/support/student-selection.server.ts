import type { Transaction } from "@/modules/postgres/public.server.ts";
import { selectedStudents } from "@/data/courses/queries.server.ts";

export type SelectedStudent = { id: bigint; groupId: bigint; version: number };

export async function lockStudentSelection(
  tx: Transaction,
  courseId: bigint,
  students: SelectedStudent[],
) {
  const rows = await selectedStudents(
    tx,
    courseId,
    students.map((s) => s.id),
  );
  const current = new Map(rows.map((row) => [row.id, row]));

  return (
    rows.length === students.length &&
    students.every((student) => {
      const row = current.get(student.id);

      return row?.groupId === student.groupId && row.version === student.version;
    })
  );
}
