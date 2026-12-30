import { z } from "zod";
import { id } from "../domain/id.shared.ts";

const parsedId = z.coerce.bigint().pipe(id);

// Сохраняем тип параметра для обратной сериализации TanStack Router.
export const urlId = z
  .union([z.int(), z.string().regex(/^[1-9]\d{0,18}$/)])
  .refine((value) => parsedId.safeParse(value).success);
