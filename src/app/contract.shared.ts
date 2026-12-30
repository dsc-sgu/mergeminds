import { coursesContract } from "../api/courses/contract.shared.ts";
import { authContract } from "../api/auth/contract.shared.ts";

export const contract = {
  auth: authContract,
  courses: coursesContract,
};
