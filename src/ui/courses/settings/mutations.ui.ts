import { createContext, useContext } from "react";
import type { Settings, ActiveStatus } from "@/domain/courses/course.shared.ts";
import { ORPCError } from "@orpc/client";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { invalidateCourse, invalidateCourseList, removeCourse } from "../cache.ui.ts";
import { type CourseInputs, rpc, settingsMutationKey } from "../client.ui.ts";
import { notifyError, notifySuccess } from "../shared/notices.ui.ts";
import { reportError } from "../shared/report-error.ui.ts";

export const PrototypeSettings = createContext<{
  save: (changes: Settings | { status: ActiveStatus }) => Promise<{ version: number }>;
  remove: () => void;
} | null>(null);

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
  const demo = useContext(PrototypeSettings);
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...settingsMutationKey(courseId), "saveSettings"],
    mutationFn: (input: Omit<CourseInputs["saveSettings"], "courseId">) =>
      demo ? demo.save(input.settings) : rpc.saveSettings.call({ ...input, courseId }),
    onSuccess: () => (demo ? undefined : invalidateCourse(cache, courseId)),
    onError: reportError,
  });
}

export function useSetStatus(courseId: bigint) {
  const demo = useContext(PrototypeSettings);
  const cache = useQueryClient();

  return useMutation({
    mutationKey: [...settingsMutationKey(courseId), "setStatus"],
    mutationFn: (input: Omit<CourseInputs["setStatus"], "courseId">) =>
      demo ? demo.save({ status: input.status }) : rpc.setStatus.call({ ...input, courseId }),
    onSuccess: () => (demo ? undefined : invalidateCourse(cache, courseId)),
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
  const demo = useContext(PrototypeSettings);
  const cache = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationKey: [...settingsMutationKey(courseId), "deleteCourse"],
    mutationFn: (input: Omit<CourseInputs["deleteCourse"], "courseId">) =>
      demo
        ? Promise.resolve({ version: input.expectedVersion + 1 })
        : rpc.deleteCourse.call({ ...input, courseId }),
    onSuccess: async () => {
      beforeLeave();
      if (demo) {
        demo.remove();

        return;
      }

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
