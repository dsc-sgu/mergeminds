import { ORPCError } from "@orpc/client";
import { notifyError } from "./notices.ui.ts";

export function reportError(error: unknown) {
  const code = error instanceof ORPCError ? error.code : undefined;

  switch (code) {
    case "STALE_COURSE":
      // Форма предлагает сохранить черновик перед загрузкой актуальной версии.
      return;
    case "FORBIDDEN":
      return notifyError("Нет доступа");
    case "NOT_FOUND":
      return notifyError("Курс не найден");
    default:
      console.error(error);

      return notifyError("Не удалось сохранить изменения");
  }
}
