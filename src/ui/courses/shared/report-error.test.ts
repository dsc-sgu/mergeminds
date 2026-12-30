import { notifications, notificationsStore } from "@mantine/notifications";
import { ORPCError } from "@orpc/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { reportError } from "./report-error.ui.ts";

describe("reportError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    notifications.clean();
  });

  it("логирует исходную неожиданную ошибку и показывает общее сообщение", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("Сбой сети");

    reportError(error);

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toBe(error);
    expect(notificationsStore.getState().notifications).toMatchObject([
      { message: "Не удалось сохранить изменения", role: "alert" },
    ]);
  });

  it("не логирует ожидаемые ошибки курса", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    for (const code of ["STALE_COURSE", "FORBIDDEN", "NOT_FOUND"]) {
      reportError(new ORPCError(code));
    }

    expect(log).not.toHaveBeenCalled();
    expect(notificationsStore.getState().notifications).toMatchObject([
      { message: "Нет доступа" },
      { message: "Курс не найден" },
    ]);
  });
});
