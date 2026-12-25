import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import type { coursesContract } from "../src/presentation/courses/contract.shared.ts";
import { GENERATE_PATH } from "./protocol.ts";

const link = new RPCLink({ url: () => `${location.origin}/rpc` });

export const courses: ContractRouterClient<typeof coursesContract> = createORPCClient(link, {
  path: ["courses"],
});

export async function generateStudents(
  courseId: bigint,
  groupId: string,
  amount: number,
  token: string,
) {
  const search = new URLSearchParams({
    courseId: String(courseId),
    groupId,
    amount: String(amount),
  });
  const response = await fetch(`${GENERATE_PATH}?${search}`, {
    method: "POST",
    headers: { "x-mm-devtools-token": token },
  });

  if (!response.ok) {
    throw new Error(`Генерация завершилась ошибкой HTTP ${response.status}`);
  }
}
