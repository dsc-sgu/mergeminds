import { coursesContract } from "../presentation/courses/contract.shared.ts";
import { authContract } from "../presentation/auth/contract.shared.ts";

export const contract = {
  auth: authContract,
  courses: coursesContract,
};
