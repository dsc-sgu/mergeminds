import { notifications } from "@mantine/notifications";

const closeButtonProps = { "aria-label": "Закрыть уведомление" };

export function notifySuccess(message: string, position?: "top-right" | "bottom-right") {
  notifications.show({ message, position, color: "green", role: "status", closeButtonProps });
}

export function notifyError(message: string, position?: "top-right" | "bottom-right") {
  notifications.show({ message, position, color: "red", role: "alert", closeButtonProps });
}
