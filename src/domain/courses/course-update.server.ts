import type { CourseAccessError } from "./course.shared.ts";

export type CourseMinRole = "owner" | "teacher";

export type LockedCourse = {
  id: bigint;
  name: string;
  status: "draft" | "open";
  version: number;
};

export type CourseUpdateContext<TTx, TCreation, TUpdate> = {
  tx: TTx;
  course: LockedCourse;
  creation: TCreation;
  update: TUpdate;
};

export type WithCourseForUpdate<TContext> = <T>(
  courseId: bigint,
  userId: bigint,
  minRole: CourseMinRole,
  run: (context: TContext) => Promise<T>,
) => Promise<T | CourseAccessError>;
