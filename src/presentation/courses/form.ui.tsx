import { useId, useRef, useState } from "react";
import { schemaResolver, useForm } from "@mantine/form";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Divider, Group, Input, Stack, Text, TextInput, Title } from "@mantine/core";
import { ORPCError } from "@orpc/client";
import { settings, type Settings } from "../../domain/courses/course.shared.ts";
import { lengthOf } from "../../domain/text.shared.ts";
import { details, type StaffCourse } from "./client.ui.ts";
import { invalidateCourseList } from "./cache.ui.ts";
import { CourseConfirmation } from "./confirmation.ui.tsx";
import { useSaveSettings, useSetStatus, useDeleteCourse, useCreateCourse } from "./mutations.ui.ts";
import { MarkdownEditor } from "../../modules/markdown/public.ui.ts";
import { EmojiPicker } from "../../modules/emoji-picker/public.ui.ts";
import { notifyError, notifySuccess } from "./notices.ui.ts";

type CourseSettingsSnapshot = {
  name: string;
  emoji: Settings["emoji"];
  description: string;
  status: StaffCourse["status"];
  version: number;
};

const empty: CourseSettingsSnapshot = {
  name: "",
  emoji: "📚",
  description: "",
  status: "draft",
  version: 0,
};

function toSettingsSnapshot(course: StaffCourse): CourseSettingsSnapshot {
  return {
    name: course.name,
    emoji: settings.shape.emoji.parse(course.emoji),
    description: course.description,
    status: course.status,
    version: course.version,
  };
}

export function CourseForm({ course }: { course?: StaffCourse }) {
  const nameId = useId();
  const [base, setBase] = useState<CourseSettingsSnapshot>(() =>
    course ? toSettingsSnapshot(course) : empty,
  );
  const form = useForm<Settings>({
    mode: "controlled",
    initialValues: { name: base.name, description: base.description, emoji: base.emoji },
    validate: schemaResolver(settings, { sync: true }),
    validateInputOnChange: true,
    transformValues: (values) => settings.parse(values),
  });

  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [dialog, setDialog] = useState<"open" | "delete">();
  const skipUnsavedChangesCheck = useRef(false);
  const dirty = form.isDirty();

  const navigate = useNavigate();
  const cache = useQueryClient();

  const saveSettings = useSaveSettings();
  const setStatus = useSetStatus();
  const deleteCourse = useDeleteCourse(() => {
    skipUnsavedChangesCheck.current = true;
  });
  const create = useCreateCourse();

  const isPending =
    create.isPending || saveSettings.isPending || setStatus.isPending || deleteCourse.isPending;

  useBlocker({
    shouldBlockFn: () =>
      dirty &&
      !skipUnsavedChangesCheck.current &&
      !window.confirm("Уйти со страницы? Несохранённые изменения будут потеряны."),
    enableBeforeUnload: () => dirty && !skipUnsavedChangesCheck.current,
  });

  function resetForm(next: CourseSettingsSnapshot) {
    setBase(next);
    form.setInitialValues({ name: next.name, emoji: next.emoji, description: next.description });
    form.reset();
    setConflict(false);
    setHasAttemptedSubmit(false);
  }

  if (course && !dirty && !conflict && !dialog && course.version > base.version) {
    resetForm(toSettingsSnapshot(course));
  }

  async function reload() {
    if (!course) {
      return;
    }

    try {
      const latest = await cache.query(details(course.id));

      if (latest.role === "student") {
        throw new Error();
      }

      resetForm(toSettingsSnapshot(latest));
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

  function handleSubmit(input: Settings) {
    if (isPending) {
      return;
    }

    if (!course) {
      create.mutate(input, {
        onSuccess: async (id) => {
          skipUnsavedChangesCheck.current = true;
          await navigate({ to: "/courses/" + id });
          notifySuccess("Курс создан");
        },
      });

      return;
    }

    saveSettings.mutate(
      { courseId: course.id, settings: input, expectedVersion: base.version },
      {
        onSuccess: ({ version }) => {
          resetForm({ ...base, ...input, version });
          notifySuccess("Изменения сохранены");
        },
        onError: (error) => {
          if (error instanceof ORPCError && error.code === "STALE_COURSE") {
            setConflict(true);
          }
        },
      },
    );
  }

  function handleStatusSaved(status: "draft" | "open", version: number) {
    setBase((current) => ({ ...current, status, version }));
    setConflict(false);
  }

  function getFieldError(field: "name" | "description", limit: number) {
    if (!hasAttemptedSubmit && lengthOf(form.values[field]) <= limit) {
      return;
    }

    const message = form.errors[field];

    return typeof message === "string" ? message : undefined;
  }

  return (
    <Stack gap="md">
      {conflict && (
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
      <form
        inert={isPending}
        noValidate
        onSubmit={(event) => {
          setHasAttemptedSubmit(true);
          form.onSubmit(handleSubmit)(event);
        }}
      >
        <Stack gap="lg">
          <Stack gap={4}>
            <Group justify="space-between" wrap="nowrap">
              <Input.Label htmlFor={nameId} fw={500} required>
                Название курса
              </Input.Label>
              <Text size="xs" c="dimmed">
                {lengthOf(form.values.name.trim())} / 120
              </Text>
            </Group>
            <Group align="start" wrap="nowrap" gap="xs">
              <EmojiPicker
                label="Выбрать эмодзи"
                emojis={settings.shape.emoji.options}
                value={form.values.emoji}
                onSelect={(emoji) => form.setFieldValue("emoji", emoji)}
              />
              <TextInput
                id={nameId}
                miw={0}
                flex={1}
                required
                {...form.getInputProps("name")}
                error={getFieldError("name", 120)}
              />
            </Group>
          </Stack>
          <MarkdownEditor
            label="Описание курса"
            required
            maxLength={4000}
            renderToolbarActions={({ insertText }) => (
              <EmojiPicker
                label="Вставить эмодзи"
                emojis={settings.shape.emoji.options}
                onSelect={insertText}
              />
            )}
            value={form.values.description}
            onChange={(description) => form.setFieldValue("description", description)}
            error={getFieldError("description", 4000)}
          />
          <Group>
            <Button type="submit" loading={isPending}>
              {course ? "Сохранить изменения" : "Создать курс"}
            </Button>
            <Button
              variant="default"
              onClick={() => {
                if (course) {
                  form.reset();
                  setHasAttemptedSubmit(false);
                } else {
                  void navigate({ to: "/" });
                }
              }}
            >
              Отмена
            </Button>
          </Group>
        </Stack>
      </form>
      {course && (
        <CourseActions
          course={course}
          snapshot={base}
          dirty={dirty}
          isPending={isPending}
          setStatus={setStatus}
          deleteCourse={deleteCourse}
          dialog={dialog}
          setDialog={setDialog}
          onStatusSaved={handleStatusSaved}
          onConflict={() => setConflict(true)}
        />
      )}
    </Stack>
  );
}

function CourseActions({
  course,
  snapshot,
  dirty,
  isPending,
  setStatus,
  deleteCourse,
  dialog,
  setDialog,
  onStatusSaved,
  onConflict,
}: {
  course: StaffCourse;
  snapshot: CourseSettingsSnapshot;
  dirty: boolean;
  isPending: boolean;
  setStatus: ReturnType<typeof useSetStatus>;
  deleteCourse: ReturnType<typeof useDeleteCourse>;
  dialog: "open" | "delete" | undefined;
  setDialog: (next: "open" | "delete" | undefined) => void;
  onStatusSaved: (status: "draft" | "open", version: number) => void;
  onConflict: () => void;
}) {
  const [confirmationName, setConfirmationName] = useState("");
  const trimmedName = confirmationName.trim();

  function changeStatus(status: "draft" | "open") {
    if (isPending) {
      return;
    }

    setStatus.mutate(
      { courseId: course.id, status, expectedVersion: snapshot.version },
      {
        onSuccess: ({ version }) => {
          setDialog(undefined);
          onStatusSaved(status, version);
          notifySuccess(status === "draft" ? "Курс возвращён в подготовку" : "Курс открыт");
        },
        onError: (error) => {
          setDialog(undefined);
          if (error instanceof ORPCError && error.code === "STALE_COURSE") {
            onConflict();
          }
        },
      },
    );
  }

  function remove() {
    if (isPending) {
      return;
    }

    deleteCourse.mutate(
      { courseId: course.id, name: trimmedName, expectedVersion: snapshot.version },
      {
        onError: (error) => {
          setDialog(undefined);
          if (
            error instanceof ORPCError &&
            (error.code === "STALE_COURSE" || (error.code === "NAME_CHANGED" && dirty))
          ) {
            onConflict();
          }
        },
      },
    );
  }

  return (
    <>
      <Divider />
      <Stack gap="xs" align="start">
        <Title order={3}>Состояние курса</Title>
        {snapshot.status === "draft" ? (
          <>
            <Button disabled={dirty || isPending} onClick={() => setDialog("open")}>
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
              disabled={course.hasStudents || isPending}
              loading={isPending}
              onClick={() => changeStatus("draft")}
            >
              Вернуть в подготовку
            </Button>
            {course.hasStudents && (
              <Text size="sm">Нельзя вернуть курс в подготовку, пока в нём есть студенты.</Text>
            )}
          </>
        )}
      </Stack>
      {course.role === "owner" && (
        <>
          <Divider />
          <Stack gap="xs" align="start">
            <Title order={3}>Удаление курса</Title>
            <Button
              color="red"
              disabled={isPending}
              onClick={() => {
                setConfirmationName("");
                setDialog("delete");
              }}
            >
              Удалить курс
            </Button>
          </Stack>
        </>
      )}
      {dialog === "open" && (
        <CourseConfirmation
          title="Открыть курс"
          opening
          delayMs={3000}
          isPending={isPending}
          cancel={() => setDialog(undefined)}
          confirm={() => changeStatus("open")}
        >
          Студенты получат доступ к содержимому курса
        </CourseConfirmation>
      )}
      {dialog === "delete" && (
        <CourseConfirmation
          title="Удалить курс"
          showCountdown={false}
          disabled={trimmedName.toLowerCase() !== snapshot.name.toLowerCase()}
          isPending={isPending}
          cancel={() => setDialog(undefined)}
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
