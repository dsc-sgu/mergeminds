import { ORPCError } from "@orpc/client";
import type { RPCLinkOptions } from "@orpc/client/fetch";
import type { Operation } from "./protocol.ts";

type Experiment = {
  courseId: bigint;
  operation: Operation;
  delay: number;
  error: boolean;
};

let experiment: Experiment | undefined;

export function currentNetwork(courseId: bigint) {
  return experiment?.courseId === courseId ? experiment : undefined;
}

export function configureNetwork(value: Experiment | undefined) {
  experiment = value;
}

export const experimentFetch: NonNullable<RPCLinkOptions<Record<never, never>>["fetch"]> = async (
  request,
  init,
  _options,
  path,
  input,
) => {
  const rule = experiment;
  const courseId =
    typeof input === "object" && input && "courseId" in input ? input.courseId : input;

  if (rule && path[0] === "courses" && path[1] === rule.operation && courseId === rule.courseId) {
    if (rule.delay > 0) {
      await new Promise<void>((done) => setTimeout(done, rule.delay));
    }

    request.signal.throwIfAborted();

    if (rule.error) {
      const error = new ORPCError("INTERNAL_SERVER_ERROR", { message: "Ошибка DevTools" });

      return Response.json({ json: error.toJSON() }, { status: error.status });
    }
  }

  return fetch(request, init);
};
