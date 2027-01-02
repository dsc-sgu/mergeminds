import { createFileRoute, notFound, retainSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import { RosterPrototype } from "@/ui/courses/roster/prototype.ui.tsx";
import "@/ui/courses/courses.css";

const sectionSchema = z.enum(["courses", "course", "students", "teachers", "blocks", "settings"]);

export const Route = createFileRoute("/prototype/roster/{-$section}")({
  beforeLoad: ({ params }) => {
    const section = sectionSchema.safeParse(params.section ?? "students");

    if (!import.meta.env.DEV || !section.success) {
      throw notFound();
    }

    return { section: section.data };
  },
  validateSearch: z.object({ variant: z.enum(["A", "B", "C"]).optional() }),
  search: { middlewares: [retainSearchParams(["variant"])] },
  component: Page,
});

function Page() {
  const { variant = "A" } = Route.useSearch();
  const { section } = Route.useRouteContext();
  const navigate = Route.useNavigate();

  return (
    <RosterPrototype
      section={section}
      variant={variant}
      go={(next) => void navigate({ params: { section: next } })}
      change={(next) =>
        void navigate({ search: { variant: next }, replace: true, resetScroll: false })
      }
    />
  );
}
