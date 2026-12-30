import { createRpcClient } from "@/modules/rpc-client/public.ui.ts";
import type { coursesContract } from "@/api/courses/contract.shared.ts";
import type { InferContractRouterInputs, InferContractRouterOutputs } from "@orpc/contract";
import type { Breadcrumb } from "@/modules/navigation/public.shared.ts";

export type CourseInputs = InferContractRouterInputs<typeof coursesContract>;
export type CourseOutputs = InferContractRouterOutputs<typeof coursesContract>;
export type ManageableCourse = Exclude<CourseOutputs["get"], { role: "student" }>;
export type Summary = CourseOutputs["list"][number];

export const rpc = createRpcClient<typeof coursesContract>("courses");

export const settingsMutationKey = (courseId: bigint) =>
  ["courses", String(courseId), "settings"] as const;
export const groupMutationKey = (courseId: bigint) =>
  ["courses", String(courseId), "groups"] as const;

const courseOptions = { retry: false, refetchOnWindowFocus: "always" } as const;

export const courseQuery = (input: bigint) => rpc.get.queryOptions({ input, ...courseOptions });
export const rosterQuery = (input: bigint) => rpc.roster.queryOptions({ input, ...courseOptions });

export function courseBreadcrumb(course: Summary): Breadcrumb {
  return { label: course.name, href: "/courses/" + course.id };
}
