import { ORPCError } from "@orpc/client";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { invalidateCourse, invalidateCourseList, removeCourse } from "./cache.ui.ts";
import { type CourseInputs, rpc, settingsMutationKey } from "./client.ui.ts";
import { notifyError, notifySuccess } from "./notices.ui.ts";

export function reportError(error: unknown) {
  const code = error instanceof ORPCError ? error.code : undefined;

  switch (code) {
    case "STALE_COURSE":
      // Форма предлагает сохранить черновик перед загрузкой актуальной версии.
      return;
    case "FORBIDDEN":
      return notifyError("Нет доступа");
    case "NOT_FOUND":
      return notifyError("Курс не найден");
    default:
      console.error(error);

      return notifyError("Не удалось сохранить изменения");
  }
}

export function useCreateCourse() {
  const cache = useQueryClient();

  return useMutation({
    ...rpc.create.mutationOptions(),
    onSuccess: () => invalidateCourseList(cache),
    onError: () => notifyError("Не удалось создать курс"),
  });
}

export function useIsSettingsMutating(courseId: bigint) {
  return useIsMutating({ mutationKey: settingsMutationKey(courseId) }) > 0;
}

export function useSaveSettings(courseId: bigint) {
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...settingsMutationKey(courseId), "saveSettings"],
    mutationFn: (input: Omit<CourseInputs["saveSettings"], "courseId">) =>
      rpc.saveSettings.call({ ...input, courseId }),
    onSuccess: () => invalidateCourse(cache, courseId),
    onError: reportError,
  });
}

export function useSetStatus(courseId: bigint) {
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...settingsMutationKey(courseId), "setStatus"],
    mutationFn: (input: Omit<CourseInputs["setStatus"], "courseId">) =>
      rpc.setStatus.call({ ...input, courseId }),
    onSuccess: () => invalidateCourse(cache, courseId),
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "HAS_STUDENTS") {
        notifyError("Сначала переведите или исключите студентов.");

        return invalidateCourse(cache, courseId);
      }

      reportError(error);
    },
  });
}

export function useDeleteCourse(courseId: bigint, beforeLeave: () => void) {
  const cache = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationKey: [...settingsMutationKey(courseId), "deleteCourse"],
    mutationFn: (input: Omit<CourseInputs["deleteCourse"], "courseId">) =>
      rpc.deleteCourse.call({ ...input, courseId }),
    onSuccess: async () => {
      beforeLeave();
      await invalidateCourseList(cache);
      await navigate({ to: "/" });
      removeCourse(cache, courseId);
      notifySuccess("Курс удалён");
    },
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "NAME_CHANGED") {
        notifyError("Название курса изменилось. Проверьте новое название.");

        return invalidateCourse(cache, courseId);
      }

      reportError(error);
    },
  });
}
