import type { ReactNode } from "react";
import { useCountdown } from "@mantine/hooks";
import { Alert, Button, Group, Modal } from "@mantine/core";

type CourseConfirmationProps = {
  title: string;
  children: ReactNode;
  delayMs?: number;
  showCountdown?: boolean;
  disabled?: boolean;
  isPending: boolean;
  cancel: () => void;
  confirm: () => void;
  opening?: boolean;
};
export function CourseConfirmation({
  title,
  children,
  delayMs = 2000,
  showCountdown = true,
  disabled,
  isPending,
  cancel,
  confirm,
  opening,
}: CourseConfirmationProps) {
  const { count, formatted } = useCountdown({ countStart: delayMs, autoStart: true });

  return (
    <Modal
      opened
      onClose={() => {
        if (!isPending) {
          cancel();
        }
      }}
      title={title}
      centered
      returnFocus
    >
      {children}
      {opening && (
        <Alert color="orange" mt="md">
          Вернуть курс в подготовку можно, только если в нём нет студентов
        </Alert>
      )}
      <Group mt="lg" justify="end">
        <Button data-autofocus variant="default" disabled={isPending} onClick={cancel}>
          Отмена
        </Button>
        <Button
          color={opening ? "blue" : "red"}
          disabled={count > 0 || disabled}
          loading={isPending}
          onClick={confirm}
        >
          {title}
          {showCountdown && count > 0 && ` (${formatted.seconds} с.)`}
        </Button>
      </Group>
    </Modal>
  );
}
