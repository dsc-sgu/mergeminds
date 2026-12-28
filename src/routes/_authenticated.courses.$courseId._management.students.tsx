import { createFileRoute } from "@tanstack/react-router";
import { rosterQuery } from "../presentation/courses/client.ui.ts";
import { z } from "zod";
import { urlId } from "../presentation/url-id.ui.ts";
import type { GroupFilterValue } from "../presentation/courses/student-selection.ui.ts";
import { Students } from "../presentation/courses/students.ui.tsx";
import { handleCourseLoadError } from "./_authenticated.courses.$courseId.tsx";
import { useManageableCourse } from "./_authenticated.courses.$courseId._management.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_management/students")({
  validateSearch: z.object({
    groupId: urlId.optional().catch(undefined),
  }),
  loader: ({ context }) =>
    context.queryClient.query(rosterQuery(context.course.id)).catch(handleCourseLoadError),
  component: StudentsPage,
});

function StudentsPage() {
  const course = useManageableCourse();
  const navigate = Route.useNavigate();
  const { groupId } = Route.useSearch();

  function selectGroup(value: GroupFilterValue) {
    if (value === "all") {
      void navigate({ search: {}, resetScroll: false });

      return;
    }

    // Числа в query-параметрах TanStack Router читает как JSON. Сохраняем точность больших ID.
    const groupId = value > BigInt(Number.MAX_SAFE_INTEGER) ? String(value) : Number(value);

    void navigate({ search: { groupId }, resetScroll: false });
  }

  return (
    <Students
      courseId={course.id}
      groupId={groupId === undefined ? "all" : BigInt(groupId)}
      onGroupSelect={selectGroup}
    />
  );
}
