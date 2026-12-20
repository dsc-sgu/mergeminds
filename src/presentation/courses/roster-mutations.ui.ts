import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { details, rosterKey, rpc } from "./client.ui.ts";
import { reportError } from "./mutations.ui.ts";
import { notifyError } from "./notices.ui.ts";

function useRosterCallbacks() {
  const cache = useQueryClient();

  function refresh(courseId: bigint) {
    return cache.invalidateQueries({ queryKey: rosterKey(courseId), exact: true });
  }

  return {
    onSuccess: (_: unknown, { courseId }: { courseId: bigint }) => refresh(courseId),
    onError: (error: unknown, { courseId }: { courseId: bigint }) => {
      switch (error instanceof ORPCError && error.code) {
        case "GROUP_EXISTS":
          // Форму переименования оставляем открытой с ошибкой у поля.
          return;
        case "ROSTER_CHANGED":
          notifyError(
            "Состав курса изменился. Проверьте список и повторите действие.",
            "top-right",
          );
          break;
        case "HAS_STUDENTS":
          notifyError("Сначала переведите или исключите студентов.", "top-right");
          break;
        case "LAST_GROUP":
          notifyError("Нельзя удалить последнюю подгруппу", "top-right");
          break;
        default:
          return reportError(error);
      }

      return refresh(courseId);
    },
  };
}

export function useGroupMutations() {
  const callbacks = useRosterCallbacks();
  const addGroup = useMutation({ ...rpc.addGroup.mutationOptions(), ...callbacks });
  const renameGroup = useMutation({ ...rpc.renameGroup.mutationOptions(), ...callbacks });
  const deleteGroup = useMutation({ ...rpc.deleteGroup.mutationOptions(), ...callbacks });

  return { addGroup, renameGroup, deleteGroup };
}

export function useRemoveTeacher() {
  return useMutation({ ...rpc.removeTeacher.mutationOptions(), ...useRosterCallbacks() });
}

export function useStudentMutations() {
  const callbacks = useRosterCallbacks();
  const cache = useQueryClient();
  const moveStudents = useMutation({ ...rpc.moveStudents.mutationOptions(), ...callbacks });
  const removeStudents = useMutation({
    ...rpc.removeStudents.mutationOptions(),
    ...callbacks,
    onSuccess: async (result, input) => {
      await Promise.all([
        callbacks.onSuccess(result, input),
        cache.invalidateQueries({ queryKey: details(input.courseId).queryKey, exact: true }),
      ]);
    },
  });

  return { moveStudents, removeStudents };
}
