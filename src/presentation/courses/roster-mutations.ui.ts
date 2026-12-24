import { ORPCError } from "@orpc/client";
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateAfterStudentRemoval, invalidateRoster } from "./cache.ui.ts";
import { rpc } from "./client.ui.ts";
import { reportError } from "./mutations.ui.ts";
import { notifyError } from "./notices.ui.ts";

function handleRosterError(cache: QueryClient, courseId: bigint, error: unknown) {
  if (error instanceof ORPCError && error.code === "ROSTER_CHANGED") {
    notifyError("Состав курса изменился. Проверьте список и повторите действие.");

    return invalidateRoster(cache, courseId);
  }

  reportError(error);
}

export function useGroupMutations() {
  const cache = useQueryClient();

  const addGroup = useMutation({
    ...rpc.addGroup.mutationOptions(),
    onSuccess: (_, { courseId }) => invalidateRoster(cache, courseId),
    onError: reportError,
  });

  const renameGroup = useMutation({
    ...rpc.renameGroup.mutationOptions(),
    onSuccess: (_, { courseId }) => invalidateRoster(cache, courseId),
    onError: (error, { courseId }) => {
      if (error instanceof ORPCError && error.code === "GROUP_EXISTS") {
        // Форма показывает ошибку у поля названия.
        return;
      }

      return handleRosterError(cache, courseId, error);
    },
  });

  const deleteGroup = useMutation({
    ...rpc.deleteGroup.mutationOptions(),
    onSuccess: (_, { courseId }) => invalidateRoster(cache, courseId),
    onError: (error, { courseId }) => {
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

  return { addGroup, renameGroup, deleteGroup };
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
