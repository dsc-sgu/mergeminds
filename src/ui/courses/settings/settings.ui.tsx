import { useState } from "react";
import { useDisclosure } from "@mantine/hooks";
import { Alert, Button, Divider, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { ORPCError } from "@orpc/client";
import type { ActiveStatus } from "@/domain/courses/course.shared.ts";
import type { ManageableCourse } from "../client.ui.ts";
import { CourseConfirmation } from "../shared/confirmation.ui.tsx";
import { CourseForm } from "./form.ui.tsx";
import { useIsSettingsMutating, useSetStatus, useDeleteCourse } from "./mutations.ui.ts";
import { notifySuccess } from "../shared/notices.ui.ts";
import { useCourseSettings, type ConflictAction } from "./use-course-settings.ui.ts";

export function CourseSettings({ course }: { course: ManageableCourse }) {
  const { base, editor, conflict, onConflict, settingsSaved, statusSaved } =
    useCourseSettings(course);
  const { dirty } = editor;
  const isPending = useIsSettingsMutating(course.id);
  const shared = {
    courseId: course.id,
    version: base.version,
    isPending: isPending || Boolean(conflict?.isReloading),
  };

  return (
    <Stack gap="md">
      {conflict && <CourseConflictAlert {...conflict} dirty={dirty} isPending={isPending} />}
      <CourseForm
        {...shared}
        onConflict={() => onConflict("apply")}
        editor={editor}
        onSaved={settingsSaved}
      />
      <Divider />
      <CourseStatusSection
        {...shared}
        onConflict={onConflict}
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
            onConflict={() => onConflict("delete")}
            name={base.name}
            beforeLeave={editor.allowLeave}
          />
        </>
      )}
    </Stack>
  );
}

const conflictTitles: Record<ConflictAction, string> = {
  apply: "Не удалось применить изменения",
  open: "Не удалось открыть курс",
  draft: "Не удалось вернуть курс в подготовку",
  delete: "Не удалось удалить курс",
};

function CourseConflictAlert({
  action,
  reload,
  copyDraft,
  dirty,
  isPending,
  isReloading,
}: {
  action: ConflictAction;
  reload: () => Promise<void>;
  copyDraft: () => Promise<void>;
  dirty: boolean;
  isPending: boolean;
  isReloading: boolean;
}) {
  return (
    <Alert color="orange" title={conflictTitles[action]}>
      <Text size="sm">
        Другой преподаватель изменил настройки курса.{" "}
        {dirty && action === "apply"
          ? "Чтобы не перезаписать его правки, мы не применили ваши."
          : "Загрузите новые настройки и попробуйте снова."}
      </Text>
      {dirty && (
        <Text size="sm" mt="xs">
          Скопируйте свои изменения перед загрузкой новых настроек, иначе они будут потеряны.
        </Text>
      )}
      <Group mt="sm">
        {dirty && <Button onClick={() => void copyDraft()}>Скопировать мои изменения</Button>}
        <Button
          variant={dirty ? "default" : "filled"}
          loading={isReloading}
          disabled={isPending}
          onClick={() => void reload()}
        >
          Загрузить новые настройки
        </Button>
      </Group>
    </Alert>
  );
}

type SectionProps = {
  courseId: bigint;
  version: number;
  isPending: boolean;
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
  onConflict: (next: ActiveStatus) => void;
  status: ActiveStatus;
  hasStudents: boolean;
  dirty: boolean;
  onSaved: (status: ActiveStatus, version: number) => void;
}) {
  const setStatus = useSetStatus(courseId);
  const [opened, { open, close }] = useDisclosure();

  function changeStatus(next: ActiveStatus) {
    if (isPending) {
      return;
    }

    setStatus.mutate(
      { status: next, expectedVersion: version },
      {
        onSuccess: (result) => {
          close();
          onSaved(next, result.version);
          notifySuccess(next === "draft" ? "Курс возвращён в подготовку" : "Курс открыт");
        },
        onError: (error) => {
          close();
          if (error instanceof ORPCError && error.code === "STALE_COURSE") {
            onConflict(next);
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
            <Button disabled={dirty || isPending} onClick={open}>
              Открыть курс
            </Button>
            {dirty && (
              <Text size="sm">Примените или отмените изменения перед открытием курса.</Text>
            )}
          </>
        ) : (
          <>
            <Button
              variant="default"
              disabled={hasStudents || isPending}
              loading={setStatus.isPending}
              onClick={() => changeStatus("draft")}
            >
              Вернуть в подготовку
            </Button>
            {hasStudents && (
              <Text size="sm">Нельзя вернуть курс в подготовку, пока в нём есть студенты.</Text>
            )}
          </>
        )}
      </Stack>
      {opened && (
        <CourseConfirmation
          title="Открыть курс"
          opening
          delayMs={3000}
          isPending={isPending}
          cancel={close}
          confirm={() => changeStatus("open")}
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
  isPending,
  beforeLeave,
  onConflict,
}: SectionProps & {
  name: string;
  onConflict: () => void;
  beforeLeave: () => void;
}) {
  const deleteCourse = useDeleteCourse(courseId, beforeLeave);
  const [confirmationName, setConfirmationName] = useState("");
  const [opened, { open, close }] = useDisclosure(false, {
    onClose: () => setConfirmationName(""),
  });
  const trimmedName = confirmationName.trim();

  function remove() {
    if (isPending) {
      return;
    }

    deleteCourse.mutate(
      { name: trimmedName, expectedVersion: version },
      {
        onError: (error) => {
          close();
          if (
            error instanceof ORPCError &&
            (error.code === "STALE_COURSE" || error.code === "NAME_CHANGED")
          ) {
            onConflict();
          }
        },
      },
    );
  }

  return (
    <>
      <Stack gap="xs" align="start">
        <Title order={3}>Удаление курса</Title>
        <Button color="red" disabled={isPending} onClick={open}>
          Удалить курс
        </Button>
      </Stack>
      {opened && (
        <CourseConfirmation
          title="Удалить курс"
          showCountdown={false}
          disabled={trimmedName.toLowerCase() !== name.toLowerCase()}
          isPending={isPending}
          cancel={close}
          confirm={remove}
        >
          Все участники потеряют доступ. Восстановить курс нельзя. Введите название{" "}
          <strong>{name}</strong>.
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
