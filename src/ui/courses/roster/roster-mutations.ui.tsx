import { Button, Stack } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { ORPCError } from "@orpc/client";
import {
  type QueryClient,
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { invalidateAfterStudentRemoval, invalidateRoster } from "../cache.ui.ts";
import { groupMutationKey, rpc } from "../client.ui.ts";
import { reportError } from "../shared/report-error.ui.ts";
import { notifyError } from "../shared/notices.ui.ts";

function handleRosterError(cache: QueryClient, courseId: bigint, error: unknown) {
  if (error instanceof ORPCError && error.code === "ROSTER_CHANGED") {
    const id = notifications.show({
      color: "yellow",
      role: "alert",
      autoClose: false,
      closeButtonProps: { "aria-label": "Закрыть уведомление" },
      message: (
        <Stack gap="xs">
          <span>Состав курса изменился. Проверьте список и повторите действие.</span>
          <Button
            size="xs"
            onClick={async () => {
              await invalidateRoster(cache, courseId);
              notifications.hide(id);
            }}
          >
            Обновить состав
          </Button>
        </Stack>
      ),
    });

    return;
  }

  reportError(error);
}

export function useIsGroupMutating(courseId: bigint) {
  return useIsMutating({ mutationKey: groupMutationKey(courseId) }) > 0;
}

export function useAddGroup(courseId: bigint) {
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...groupMutationKey(courseId), "add"],
    mutationFn: () => rpc.addGroup.call({ courseId }),
    onSuccess: () => invalidateRoster(cache, courseId),
    onError: reportError,
  });
}

export function useRenameGroup(courseId: bigint, groupId: bigint, onNameTaken: () => void) {
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...groupMutationKey(courseId), "rename"],
    mutationFn: (values: { name: string; expectedVersion: number }) =>
      rpc.renameGroup.call({ courseId, groupId, ...values }),
    onSuccess: () => invalidateRoster(cache, courseId),
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "GROUP_EXISTS") {
        return onNameTaken();
      }

      return handleRosterError(cache, courseId, error);
    },
  });
}

export function useDeleteGroup(courseId: bigint) {
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...groupMutationKey(courseId), "delete"],
    mutationFn: ({ id, version }: { id: bigint; version: number }) =>
      rpc.deleteGroup.call({ courseId, groupId: id, expectedVersion: version }),
    onSuccess: () => invalidateRoster(cache, courseId),
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "HAS_STUDENTS") {
        notifyError("Сначала переведите или исключите студентов.");

        return invalidateRoster(cache, courseId);
      }

      if (error instanceof ORPCError && error.code === "LAST_GROUP") {
        notifyError("Нельзя удалить последнюю подгруппу");

        return invalidateRoster(cache, courseId);
      }

      return handleRosterError(cache, courseId, error);
    },
  });
}

export function useRemoveTeacher() {
  const cache = useQueryClient();

  return useMutation({
    ...rpc.removeTeacher.mutationOptions(),
    onSuccess: (_, { courseId }) => invalidateRoster(cache, courseId),
    onError: (error, { courseId }) => handleRosterError(cache, courseId, error),
  });
}

export function useStudentMutations() {
  const cache = useQueryClient();

  const moveStudents = useMutation({
    ...rpc.moveStudents.mutationOptions(),
    onSuccess: (_, { courseId }) => invalidateRoster(cache, courseId),
    onError: (error, { courseId }) => handleRosterError(cache, courseId, error),
  });

  const removeStudents = useMutation({
    ...rpc.removeStudents.mutationOptions(),
    onSuccess: (_, { courseId }) => invalidateAfterStudentRemoval(cache, courseId),
    onError: (error, { courseId }) => handleRosterError(cache, courseId, error),
  });

  return { moveStudents, removeStudents };
}
