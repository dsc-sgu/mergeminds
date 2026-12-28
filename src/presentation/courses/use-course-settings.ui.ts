import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ORPCError } from "@orpc/client";
import { settings, type Settings, type ActiveStatus } from "../../domain/courses/course.shared.ts";
import { details, type ManageableCourse } from "./client.ui.ts";
import { invalidateCourseList } from "./cache.ui.ts";
import { useCourseEditor } from "./form.ui.tsx";
import { notifyError, notifySuccess } from "./notices.ui.ts";

export type CourseConflict =
  | { kind: "alreadyUpdated"; dismiss: () => void }
  | { kind: "needsReload"; reload: () => Promise<void>; copyDraft?: () => Promise<void> };

function fields({ name, description, emoji }: ManageableCourse): Settings {
  return { name, description, emoji: settings.shape.emoji.parse(emoji) };
}

export function useCourseSettings(course: ManageableCourse) {
  const cache = useQueryClient();
  const [base, setBase] = useState(course);
  const [rejectedVersion, setRejectedVersion] = useState<number>();
  const editor = useCourseEditor(fields(base));
  const { form, dirty } = editor;

  const needsReload = rejectedVersion === base.version;

  function resetForm(next: ManageableCourse) {
    setBase(next);
    editor.reset(fields(next));
    setRejectedVersion(undefined);
  }

  if (!dirty && !needsReload && course.version > base.version) {
    resetForm(course);
  }

  async function reload() {
    try {
      const latest = await cache.query(details(course.id));

      if (latest.role === "student") {
        throw new Error();
      }

      resetForm(latest);
      void invalidateCourseList(cache);
    } catch (error) {
      if (error instanceof ORPCError && error.code === "NOT_FOUND") {
        notifyError("Курс не найден");

        return;
      }

      notifyError("Не удалось загрузить актуальную версию курса");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `Название курса: ${form.values.name}\nЭмодзи: ${form.values.emoji}\nОписание курса:\n${form.values.description}`,
      );
      notifySuccess("Изменения скопированы");
    } catch {
      notifyError("Не удалось скопировать изменения");
    }
  }

  function statusSaved(status: ActiveStatus, version: number) {
    setBase((current) => (current.version > version ? current : { ...current, status, version }));
    setRejectedVersion(undefined);
  }

  function settingsSaved(values: Settings, version: number) {
    resetForm({ ...base, ...values, version });
  }

  function getConflict(): CourseConflict | undefined {
    if (rejectedVersion === undefined) {
      return undefined;
    }

    if (needsReload) {
      return { kind: "needsReload", reload, copyDraft: dirty ? copy : undefined };
    }

    return { kind: "alreadyUpdated", dismiss: () => setRejectedVersion(undefined) };
  }

  return {
    base,
    editor,
    conflict: getConflict(),
    onConflict: setRejectedVersion,
    settingsSaved,
    statusSaved,
  };
}
