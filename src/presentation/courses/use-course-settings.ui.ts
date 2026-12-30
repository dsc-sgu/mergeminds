import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ORPCError } from "@orpc/client";
import { settings, type Settings, type ActiveStatus } from "@/domain/courses/course.shared.ts";
import { courseQuery, type ManageableCourse } from "./client.ui.ts";
import { invalidateCourseList } from "./cache.ui.ts";
import { useCourseEditor } from "./form.ui.tsx";
import { notifyError, notifySuccess } from "./notices.ui.ts";

export type ConflictAction = "apply" | "delete" | ActiveStatus;

function fields({ name, description, emoji }: ManageableCourse): Settings {
  return { name, description, emoji: settings.shape.emoji.parse(emoji) };
}

export function useCourseSettings(course: ManageableCourse) {
  const cache = useQueryClient();
  const [base, setBase] = useState(course);
  const [conflictAction, setConflictAction] = useState<ConflictAction>();
  const [isReloading, setIsReloading] = useState(false);
  const editor = useCourseEditor(fields(base));
  const { form } = editor;

  function resetForm(next: ManageableCourse) {
    setBase(next);
    editor.reset(fields(next));
    setConflictAction(undefined);
  }

  async function reload() {
    setIsReloading(true);

    try {
      const query = courseQuery(course.id);

      await cache.invalidateQueries({ queryKey: query.queryKey, exact: true, refetchType: "none" });
      const latest = await cache.query(query);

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

      notifyError("Не удалось загрузить новые настройки");
    } finally {
      setIsReloading(false);
    }
  }

  async function copyDraft() {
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
    setBase({ ...base, status, version });
    setConflictAction(undefined);
  }

  function settingsSaved(values: Settings, version: number) {
    resetForm({ ...base, ...values, version });
  }

  return {
    base,
    editor,
    conflict: conflictAction
      ? { action: conflictAction, reload, copyDraft, isReloading }
      : undefined,
    onConflict: setConflictAction,
    settingsSaved,
    statusSaved,
  };
}
