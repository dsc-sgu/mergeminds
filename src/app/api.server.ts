import { coursesApi } from "../presentation/courses/api.server.ts";
import type { Router } from "@orpc/server";
import { authApi } from "../presentation/auth/api.server.ts";
import type { contract } from "./contract.shared.ts";
import type { RequestContext } from "./request-context.server.ts";

export const api = {
  auth: authApi,
  courses: coursesApi,
} satisfies Router<typeof contract, RequestContext>;
