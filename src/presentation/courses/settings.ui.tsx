import { useState } from "react";
import { Alert, Button, Divider, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { ORPCError } from "@orpc/client";
import type { ActiveStatus } from "../../domain/courses/course.shared.ts";
import type { ManageableCourse } from "./client.ui.ts";
import { CourseConfirmation } from "./confirmation.ui.tsx";
import { CourseForm } from "./form.ui.tsx";
import { useIsSettingsMutating, useSetStatus, useDeleteCourse } from "./mutations.ui.ts";
import { notifySuccess } from "./notices.ui.ts";
import { useCourseSettings, type CourseConflict } from "./use-course-settings.ui.ts";

export function CourseSettings({ course }: { course: ManageableCourse }) {
  const { base, editor, conflict, onConflict, settingsSaved, statusSaved } =
    useCourseSettings(course);
  const { dirty } = editor;
  const shared = {
    courseId: course.id,
    version: base.version,
    isPending: useIsSettingsMutating(course.id),
    onConflict,
  };

  return (
    <Stack gap="md">
      {conflict && <CourseConflictAlert conflict={conflict} />}
      <CourseForm {...shared} editor={editor} onSaved={settingsSaved} />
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

function CourseConflictAlert({ conflict }: { conflict: CourseConflict }) {
  if (conflict.kind === "alreadyUpdated") {
    return (
      <Alert
        color="orange"
        title="Другой преподаватель изменил курс"
        withCloseButton
        closeButtonLabel="Скрыть предупреждение об изменении курса"
        onClose={conflict.dismiss}
      >
        Действие не выполнено. В форме уже показана новая версия курса.
      </Alert>
    );
  }

  const { copyDraft, reload } = conflict;

  return (
    <Alert color="orange" title="Другой преподаватель изменил курс">
      {copyDraft
        ? "Ваше действие не применено, а несохранённые правки сохранены в форме. Скопируйте их перед загрузкой актуальной версии."
        : "Ваше действие не применено, потому что курс был обновлён. Загрузите актуальную версию и повторите при необходимости."}
      <Group mt="sm">
        {copyDraft && <Button onClick={() => void copyDraft()}>Скопировать мои изменения</Button>}
        <Button variant={copyDraft ? "default" : "filled"} onClick={() => void reload()}>
          Загрузить актуальную версию
        </Button>
      </Group>
    </Alert>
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
