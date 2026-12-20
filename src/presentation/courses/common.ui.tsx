import { useContext, createContext, useState, useEffect, type ReactNode } from "react";
import { Alert, Button, Group, Modal, Notification, Text } from "@mantine/core";
import { CircleDashedIcon } from "@phosphor-icons/react";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InferContractRouterErrorMap } from "@orpc/contract";
import type { coursesContract } from "./contract.shared.ts";
import { rpc, type CourseInputs, type CourseOutputs } from "./client.ui.ts";
import "./courses.css";

const Notices = createContext<(text: string, error?: boolean) => void>(() => {});

export const useNotice = () => useContext(Notices);
export function NoticesProvider({ children }: { children: ReactNode }) {
  const [notice, set] = useState<{ text: string; error?: boolean }>();

  useEffect(() => {
    if (!notice) {
      return;
    }

    const timer = setTimeout(() => set(undefined), 4000);

    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <Notices.Provider value={(text, error) => set({ text, error })}>
      <div className="course-surface">
        {children}
        {notice && (
          <Notification
            className="course-notice"
            role="status"
            color={notice.error ? "red" : "green"}
            onClose={() => set(undefined)}
          >
            {notice.text}
          </Notification>
        )}
      </div>{" "}
    </Notices.Provider>
  );
}

type KeysOfUnion<T> = T extends unknown ? keyof T : never;
type CourseErrorCode = Exclude<
  KeysOfUnion<InferContractRouterErrorMap<typeof coursesContract>>,
  "UNAUTHORIZED"
>;

export type CourseMutation<K extends keyof CourseInputs> = ReturnType<
  typeof useCourseMutation<CourseInputs[K], CourseOutputs[K]>
>;

const errorMessages: Record<CourseErrorCode, string> = {
  GROUP_EXISTS: "Подгруппа с таким названием уже есть",
  ROSTER_CHANGED: "Состав курса изменился. Проверьте список и повторите действие.",
  HAS_STUDENTS: "Сначала переведите или исключите студентов.",
  LAST_GROUP: "Нельзя удалить последнюю подгруппу",
  FORBIDDEN: "Нет доступа",
  NOT_FOUND: "Курс не найден",
  NAME_CHANGED: "Название курса изменилось. Проверьте новое название.",
  STALE_COURSE: "Другой преподаватель изменил курс",
};

const silentErrors = new Set<string>(["STALE_COURSE", "GROUP_EXISTS"]);
const staleErrors = new Set<string>([
  "NAME_CHANGED",
  "ROSTER_CHANGED",
  "HAS_STUDENTS",
  "LAST_GROUP",
]);

export function useCourseMutation<TInput, TOutput>(
  action: (input: TInput) => Promise<TOutput>,
  options?: { invalidate?: boolean },
) {
  const cache = useQueryClient();
  const notify = useNotice();
  const shouldInvalidate = options?.invalidate ?? true;

  return useMutation({
    mutationFn: (input: TInput) => action(input),
    onSuccess: async () => {
      if (shouldInvalidate) {
        await cache.invalidateQueries({ queryKey: rpc.key() });
      }
    },
    onError: async (error) => {
      const code = error instanceof ORPCError ? error.code : "";

      if (!silentErrors.has(code)) {
        const message = Object.hasOwn(errorMessages, code)
          ? errorMessages[code as CourseErrorCode]
          : "Не удалось сохранить изменения";

        notify(message, true);
      }

      if (staleErrors.has(code)) {
        await cache.invalidateQueries({ queryKey: rpc.key() });
      }
    },
  });
}

export function Draft() {
  return (
    <Group gap={6} c="dimmed" wrap="nowrap">
      <CircleDashedIcon size={17} />
      <Text size="sm">В подготовке</Text>
    </Group>
  );
}

type ConfirmationProps = {
  title: string;
  children: ReactNode;
  delay?: boolean;
  disabled?: boolean;
  busy: boolean;
  cancel: () => void;
  confirm: () => void;
  opening?: boolean;
};
export function Confirmation({
  title,
  children,
  delay,
  disabled,
  busy,
  cancel,
  confirm,
  opening,
}: ConfirmationProps) {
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
