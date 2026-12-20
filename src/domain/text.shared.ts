import { z } from "zod";

export const lengthOf = (text: string) => Array.from(text).length;

export function requiredText(maxLength: number) {
  return z
    .string()
    .refine((v) => v.trim().length > 0, "Заполните поле")
    .refine((v) => lengthOf(v) <= maxLength, `Не более ${maxLength} символов`)
    .refine((v) => !v.includes("\0"), "Недопустимый символ");
}

export function requiredTrimmedText(maxLength: number) {
  return z.string().trim().pipe(requiredText(maxLength));
}
