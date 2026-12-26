import { useId, useRef, useState } from "react";
import { schemaResolver, useForm } from "@mantine/form";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { Button, Group, Input, Stack, Text, TextInput } from "@mantine/core";
import { ORPCError } from "@orpc/client";
import { settings, type Settings } from "../../domain/courses/course.shared.ts";
import { lengthOf } from "../../domain/text.shared.ts";
import { useCreateCourse, useSaveSettings } from "./mutations.ui.ts";
import { MarkdownEditor } from "../../modules/markdown/public.ui.ts";
import { EmojiPicker } from "../../modules/emoji-picker/public.ui.ts";
import { notifySuccess } from "./notices.ui.ts";

export function useCourseEditor(initialValues: Settings) {
  const form = useForm<Settings>({
    mode: "controlled",
    initialValues,
    validate: schemaResolver(settings, { sync: true }),
    validateInputOnChange: true,
    transformValues: (values) => settings.parse(values),
  });
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const skipUnsavedChangesCheck = useRef(false);
  const dirty = form.isDirty();

  useBlocker({
    shouldBlockFn: () =>
      dirty &&
      !skipUnsavedChangesCheck.current &&
      !window.confirm("Уйти со страницы? Несохранённые изменения будут потеряны."),
    enableBeforeUnload: () => dirty && !skipUnsavedChangesCheck.current,
  });

  function reset(values?: Settings) {
    if (values) {
      form.setInitialValues(values);
    }

    form.reset();
    setHasAttemptedSubmit(false);
  }

  function allowLeave() {
    skipUnsavedChangesCheck.current = true;
  }

  return { form, dirty, reset, allowLeave, hasAttemptedSubmit, setHasAttemptedSubmit };
}

type Editor = ReturnType<typeof useCourseEditor>;

export function NewCourseForm() {
  const editor = useCourseEditor({ name: "", emoji: "📚", description: "" });
  const navigate = useNavigate();
  const create = useCreateCourse();

  function submit(input: Settings) {
    create.mutate(input, {
      onSuccess: async (id) => {
        editor.allowLeave();
        await navigate({ to: "/courses/" + id });
        notifySuccess("Курс создан");
      },
    });
  }

  return (
    <CourseFields
      editor={editor}
      isPending={create.isPending}
      submitLabel="Создать курс"
      onSubmit={submit}
      onCancel={() => void navigate({ to: "/" })}
    />
  );
}

export function CourseForm({
  courseId,
  version,
  editor,
  isPending,
  onSaved,
  onConflict,
}: {
  courseId: bigint;
  version: number;
  editor: Editor;
  isPending: boolean;
  onSaved: (values: Settings, version: number) => void;
  onConflict: (version: number) => void;
}) {
  const saveSettings = useSaveSettings(courseId);

  function submit(input: Settings) {
    saveSettings.mutate(
      { settings: input, expectedVersion: version },
      {
        onSuccess: (result) => {
          onSaved(input, result.version);
          notifySuccess("Изменения сохранены");
        },
        onError: (error) => {
          if (error instanceof ORPCError && error.code === "STALE_COURSE") {
            onConflict(version);
          }
        },
      },
    );
  }

  return (
    <CourseFields
      editor={editor}
      isPending={isPending}
      submitLabel="Сохранить изменения"
      onSubmit={submit}
      onCancel={() => editor.reset()}
    />
  );
}

function CourseFields({
  editor,
  isPending,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  editor: Editor;
  isPending: boolean;
  submitLabel: string;
  onSubmit: (values: Settings) => void;
  onCancel: () => void;
}) {
  const nameId = useId();
  const { form, hasAttemptedSubmit, setHasAttemptedSubmit } = editor;

  function getFieldError(field: "name" | "description", limit: number) {
    if (!hasAttemptedSubmit && lengthOf(form.values[field]) <= limit) {
      return;
    }

    const message = form.errors[field];

    return typeof message === "string" ? message : undefined;
  }

  return (
    <form
      inert={isPending}
      noValidate
      onSubmit={(event) => {
        if (isPending) {
          event.preventDefault();

          return;
        }

        setHasAttemptedSubmit(true);
        form.onSubmit(onSubmit)(event);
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
            {submitLabel}
          </Button>
          <Button variant="default" onClick={onCancel}>
            Отмена
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
