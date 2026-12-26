import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Divider, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { ORPCError } from "@orpc/client";
import { settings, type Settings, type ActiveStatus } from "../../domain/courses/course.shared.ts";
import { details, type StaffCourse } from "./client.ui.ts";
import { invalidateCourseList } from "./cache.ui.ts";
import { CourseConfirmation } from "./confirmation.ui.tsx";
import { CourseForm, useCourseEditor } from "./form.ui.tsx";
import { useIsSettingsMutating, useSetStatus, useDeleteCourse } from "./mutations.ui.ts";
import { notifyError, notifySuccess } from "./notices.ui.ts";

function fields({ name, description, emoji }: StaffCourse): Settings {
  return { name, description, emoji: settings.shape.emoji.parse(emoji) };
}

export function CourseSettings({ course }: { course: StaffCourse }) {
  const cache = useQueryClient();
  const [base, setBase] = useState(course);
  const [conflictVersion, setConflictVersion] = useState<number>();
  const editor = useCourseEditor(fields(base));
  const { form, dirty } = editor;

  const isPending = useIsSettingsMutating(course.id);
  const needsReload = conflictVersion === base.version;
  const shared = {
    courseId: course.id,
    version: base.version,
    isPending,
    onConflict: setConflictVersion,
  };

  function resetForm(next: StaffCourse) {
    setBase(next);
    editor.reset(fields(next));
    setConflictVersion(undefined);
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
    setConflictVersion(undefined);
  }

  return (
    <Stack gap="md">
      {conflictVersion !== undefined && !needsReload && (
        <Alert
          color="orange"
          title="Другой преподаватель изменил курс"
          withCloseButton
          onClose={() => setConflictVersion(undefined)}
        >
          Действие не выполнено. В форме уже показана новая версия курса.
        </Alert>
      )}
      {needsReload && (
        <Alert color="orange" title="Другой преподаватель изменил курс">
          {dirty
            ? "Ваше действие не применено, а несохранённые правки сохранены в форме. Скопируйте их перед загрузкой актуальной версии."
            : "Ваше действие не применено, потому что курс был обновлён. Загрузите актуальную версию и повторите при необходимости."}
          <Group mt="sm">
            {dirty && <Button onClick={() => void copy()}>Скопировать мои изменения</Button>}
            <Button variant={dirty ? "default" : "filled"} onClick={() => void reload()}>
              Загрузить актуальную версию
            </Button>
          </Group>
        </Alert>
      )}
      <CourseForm
        {...shared}
        editor={editor}
        onSaved={(values, version) => resetForm({ ...base, ...values, version })}
      />
      <Divider />
      <CourseStatusSection
        {...shared}
        status={base.status}
        hasStudents={course.hasStudents}
        dirty={dirty}
        onSaved={statusSaved}
      />
      {course.role === "owner" && (
        <>
          <Divider />
          <CourseDeletionSection
            {...shared}
            name={base.name}
            dirty={dirty}
            beforeLeave={editor.allowLeave}
          />
        </>
      )}
    </Stack>
  );
}

type SectionProps = {
  courseId: bigint;
  version: number;
  dirty: boolean;
  isPending: boolean;
  onConflict: (version: number) => void;
};

function CourseStatusSection({
  courseId,
  status,
  version,
  hasStudents,
  dirty,
  isPending,
  onSaved,
  onConflict,
}: SectionProps & {
  status: ActiveStatus;
  hasStudents: boolean;
  onSaved: (status: ActiveStatus, version: number) => void;
}) {
  const setStatus = useSetStatus(courseId);
  const [openingVersion, setOpeningVersion] = useState<number>();

  function changeStatus(next: ActiveStatus, expectedVersion: number) {
    if (isPending) {
      return;
    }

    setStatus.mutate(
      { status: next, expectedVersion },
      {
        onSuccess: (result) => {
          setOpeningVersion(undefined);
          onSaved(next, result.version);
          notifySuccess(next === "draft" ? "Курс возвращён в подготовку" : "Курс открыт");
        },
        onError: (error) => {
          setOpeningVersion(undefined);
          if (error instanceof ORPCError && error.code === "STALE_COURSE") {
            onConflict(expectedVersion);
          }
        },
      },
    );
  }

  return (
    <>
      <Stack gap="xs" align="start">
        <Title order={3}>Состояние курса</Title>
        {status === "draft" ? (
          <>
            <Button disabled={dirty || isPending} onClick={() => setOpeningVersion(version)}>
              Открыть курс
            </Button>
            {dirty && (
              <Text size="sm">Сохраните или отмените изменения перед открытием курса.</Text>
            )}
          </>
        ) : (
          <>
            <Button
              variant="default"
              disabled={hasStudents || isPending}
              loading={setStatus.isPending}
              onClick={() => changeStatus("draft", version)}
            >
              Вернуть в подготовку
            </Button>
            {hasStudents && (
              <Text size="sm">Нельзя вернуть курс в подготовку, пока в нём есть студенты.</Text>
            )}
          </>
        )}
      </Stack>
      {openingVersion !== undefined && (
        <CourseConfirmation
          title="Открыть курс"
          opening
          delayMs={3000}
          isPending={isPending}
          cancel={() => setOpeningVersion(undefined)}
          confirm={() => changeStatus("open", openingVersion)}
        >
          Студенты получат доступ к содержимому курса
        </CourseConfirmation>
      )}
    </>
  );
}

function CourseDeletionSection({
  courseId,
  name,
  version,
  dirty,
  isPending,
  beforeLeave,
  onConflict,
}: SectionProps & {
  name: string;
  beforeLeave: () => void;
}) {
  const deleteCourse = useDeleteCourse(courseId, beforeLeave);
  const [snapshot, setSnapshot] = useState<{ name: string; version: number }>();
  const [confirmationName, setConfirmationName] = useState("");
  const trimmedName = confirmationName.trim();

  function remove() {
    if (isPending || !snapshot) {
      return;
    }

    deleteCourse.mutate(
      { name: trimmedName, expectedVersion: snapshot.version },
      {
        onError: (error) => {
          setSnapshot(undefined);
          if (
            error instanceof ORPCError &&
            (error.code === "STALE_COURSE" || (error.code === "NAME_CHANGED" && dirty))
          ) {
            onConflict(snapshot.version);
          }
        },
      },
    );
  }

  return (
    <>
      <Stack gap="xs" align="start">
        <Title order={3}>Удаление курса</Title>
        <Button
          color="red"
          disabled={isPending}
          onClick={() => {
            setConfirmationName("");
            setSnapshot({ name, version });
          }}
        >
          Удалить курс
        </Button>
      </Stack>
      {snapshot && (
        <CourseConfirmation
          title="Удалить курс"
          showCountdown={false}
          disabled={trimmedName.toLowerCase() !== snapshot.name.toLowerCase()}
          isPending={isPending}
          cancel={() => setSnapshot(undefined)}
          confirm={remove}
        >
          Все участники потеряют доступ. Восстановить курс нельзя. Введите название{" "}
          <strong>{snapshot.name}</strong>.
          <TextInput
            mt="md"
            data-autofocus
            label="Название курса для подтверждения"
            value={confirmationName}
            onChange={(e) => setConfirmationName(e.currentTarget.value)}
          />
        </CourseConfirmation>
      )}
    </>
  );
}
