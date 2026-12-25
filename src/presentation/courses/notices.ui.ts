import { notifications } from "@mantine/notifications";

const closeButtonProps = { "aria-label": "Закрыть уведомление" };

export function notifySuccess(message: string) {
  notifications.show({ message, color: "green", role: "status", closeButtonProps });
}

export function notifyError(message: string) {
  notifications.show({ message, color: "red", role: "alert", closeButtonProps });
}

export function notifySelectionCleared() {
  notifications.show({
    message: "Выделение снято, потому что изменился список студентов.",
    color: "yellow",
    role: "alert",
    autoClose: false,
    closeButtonProps,
  });
}
