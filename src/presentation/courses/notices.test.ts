import { notifications, notificationsStore } from "@mantine/notifications";
import { afterEach, expect, it } from "vitest";
import { notifyError, notifySuccess, notifyWarning } from "./notices.ui.ts";

afterEach(() => notifications.clean());

it("показывает ошибку, сохраняя предыдущее уведомление об успехе", () => {
  notifySuccess("Курс создан");
  notifyError("Нет доступа");

  const { notifications: visible } = notificationsStore.getState();

  expect(visible).toMatchObject([
    { message: "Курс создан", color: "green", role: "status" },
    { message: "Нет доступа", color: "red", role: "alert" },
  ]);
  for (const notice of visible) {
    expect(notice.closeButtonProps?.["aria-label"]).toBe("Закрыть уведомление");
  }
});

it("показывает предупреждение о снятом выделении", () => {
  notifyWarning("Выделение снято");

  expect(notificationsStore.getState().notifications).toMatchObject([
    {
      message: "Выделение снято",
      color: "yellow",
      role: "alert",
      closeButtonProps: { "aria-label": "Закрыть уведомление" },
    },
  ]);
});
