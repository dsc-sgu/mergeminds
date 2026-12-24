import { notifications } from "@mantine/notifications";

const closeButtonProps = { "aria-label": "Закрыть уведомление" };

export function notifySuccess(message: string) {
  notifications.show({ message, color: "green", role: "status", closeButtonProps });
}

export function notifyError(message: string) {
  notifications.show({ message, color: "red", role: "alert", closeButtonProps });
}
