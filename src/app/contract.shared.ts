import { coursesContract } from "../presentation/courses/contract.shared.ts";
import { authContract } from "../presentation/auth/contract.shared.ts";
// plop:imports

export const contract = {
  auth: authContract,
  courses: coursesContract,
  // plop:contracts
};
