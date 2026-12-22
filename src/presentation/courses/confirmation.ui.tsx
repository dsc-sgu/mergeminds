import { useState, useEffect, type ReactNode } from "react";
import { Alert, Button, Group, Modal } from "@mantine/core";

type CourseConfirmationProps = {
  title: string;
  children: ReactNode;
  delay?: boolean;
  disabled?: boolean;
  busy: boolean;
  cancel: () => void;
  confirm: () => void;
  opening?: boolean;
};
export function CourseConfirmation({
  title,
  children,
  delay,
  disabled,
  busy,
  cancel,
  confirm,
  opening,
}: CourseConfirmationProps) {
  const [ready, setReady] = useState(!delay);

  useEffect(() => {
    if (!delay) {
      return;
    }

    const timer = setTimeout(() => setReady(true), 2000);

    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <Modal
      opened
      onClose={() => {
        if (!busy) {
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
        <Button data-autofocus variant="default" disabled={busy} onClick={cancel}>
          Отмена
        </Button>
        <Button
          color={opening ? "blue" : "red"}
          disabled={!ready || disabled}
          loading={busy}
          onClick={confirm}
        >
          {title}
        </Button>
      </Group>
    </Modal>
  );
}
