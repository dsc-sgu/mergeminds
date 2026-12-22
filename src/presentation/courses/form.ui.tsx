import { useId, useRef, useState } from "react";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Divider, Group, Input, Stack, Text, TextInput, Title } from "@mantine/core";
import { ORPCError } from "@orpc/client";
import { settings, type Settings } from "../../domain/courses/course.shared.ts";
import { lengthOf } from "../../domain/text.shared.ts";
import { rpc, details, type StaffCourse } from "./client.ui.ts";
import { Confirmation, useCourseMutation, type CourseMutation } from "./common.ui.tsx";
import { MarkdownEditor } from "../../modules/markdown/public.ui.ts";
import { EmojiPicker } from "../../modules/emoji-picker/public.ui.ts";
import { notifyError, notifySuccess } from "./notices.ui.ts";

type Snapshot = {
  name: string;
  emoji: Settings["emoji"];
  description: string;
  status: StaffCourse["status"];
  version: number;
};

const empty: Snapshot = {
  name: "",
  emoji: "📚",
  description: "",
  status: "draft",
  version: 0,
};

function values(course: StaffCourse): Snapshot {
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
  const [base, setBase] = useState<Snapshot>(() => (course ? values(course) : empty));
  const [draft, setDraft] = useState<Settings>(() => ({
    name: base.name,
    emoji: base.emoji,
    description: base.description,
  }));
  const [revision, resetEditor] = useState(0);

  const [submitted, submit] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [dialog, setDialog] = useState<"open" | "delete">();
  const leaving = useRef(false);
  const dirty =
    draft.name !== base.name ||
    draft.description !== base.description ||
    draft.emoji !== base.emoji;

  const navigate = useNavigate();
  const cache = useQueryClient();

  const saveSettings = useCourseMutation(rpc.saveSettings.call);
  const setStatus = useCourseMutation(rpc.setStatus.call);
  const deleteCourse = useCourseMutation(rpc.deleteCourse.call, { invalidate: false });
  const create = useMutation({
    mutationFn: (input: Settings) => rpc.create.call(input),
    onError: () => notifyError("Не удалось создать курс"),
  });

  const validation = settings.safeParse(draft);
  const busy =
    create.isPending || saveSettings.isPending || setStatus.isPending || deleteCourse.isPending;

  useBlocker({
    shouldBlockFn: () =>
      dirty &&
      !leaving.current &&
      !window.confirm("Уйти со страницы? Несохранённые изменения будут потеряны."),
    enableBeforeUnload: () => dirty && !leaving.current,
  });
  function replace(next: Snapshot) {
    setBase(next);
    setDraft({ name: next.name, emoji: next.emoji, description: next.description });
    setConflict(false);
    submit(false);
    resetEditor((n) => n + 1);
  }

  if (course && !dirty && !conflict && !dialog && course.version > base.version) {
    replace(values(course));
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

      replace(values(latest));
      void cache.invalidateQueries({ queryKey: rpc.list.key() });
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
        `Название курса: ${draft.name}\nЭмодзи: ${draft.emoji}\nОписание курса:\n${draft.description}`,
      );
      notifySuccess("Изменения скопированы");
    } catch {
      notifyError("Не удалось скопировать изменения");
    }
  }

  function save() {
    submit(true);
    if (!validation.success || busy) {
      return;
    }

    if (!course) {
      create.mutate(validation.data, {
        onSuccess: async (id) => {
          leaving.current = true;
          await cache.invalidateQueries({ queryKey: rpc.list.key() });
          await navigate({ to: "/courses/" + id });
          notifySuccess("Курс создан");
        },
      });

      return;
    }

    saveSettings.mutate(
      { courseId: course.id, settings: validation.data, expectedVersion: base.version },
      {
        onSuccess: ({ version }) => {
          replace({ ...base, ...validation.data, version });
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

  function handleStateSaved(status: "draft" | "open", version: number) {
    setBase((current) => ({ ...current, status, version }));
    setConflict(false);
  }

  function error(field: "name" | "description", limit: number) {
    if (!submitted && lengthOf(draft[field]) <= limit) {
      return;
    }

    return validation.error?.issues.find((i) => i.path[0] === field)?.message;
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
        inert={busy}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Stack gap="lg">
          <Stack gap={4}>
            <Group justify="space-between" wrap="nowrap">
              <Input.Label htmlFor={nameId} fw={500} required>
                Название курса
              </Input.Label>
              <Text size="xs" c="dimmed">
                {lengthOf(draft.name.trim())} / 120
              </Text>
            </Group>
            <Group align="start" wrap="nowrap" gap="xs">
              <EmojiPicker
                label="Выбрать эмодзи"
                emojis={settings.shape.emoji.options}
                value={draft.emoji}
                onSelect={(emoji) => setDraft({ ...draft, emoji })}
              />
              <TextInput
                id={nameId}
                miw={0}
                flex={1}
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.currentTarget.value })}
                error={error("name", 120)}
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
            key={revision}
            value={draft.description}
            onChange={(description) => setDraft({ ...draft, description })}
            error={error("description", 4000)}
          />
          <Group>
            <Button type="submit" loading={busy}>
              {course ? "Сохранить изменения" : "Создать курс"}
            </Button>
            <Button
              variant="default"
              onClick={() => {
                if (course) {
                  setDraft({ name: base.name, emoji: base.emoji, description: base.description });
                  submit(false);
                  resetEditor((n) => n + 1);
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
        <CourseState
          course={course}
          snapshot={base}
          dirty={dirty}
          busy={busy}
          setStatus={setStatus}
          deleteCourse={deleteCourse}
          dialog={dialog}
          setDialog={setDialog}
          onStateSaved={handleStateSaved}
          onConflict={() => setConflict(true)}
          leave={() => {
            leaving.current = true;
          }}
        />
      )}
    </Stack>
  );
}

function CourseState({
  course,
  snapshot,
  dirty,
  busy,
  setStatus,
  deleteCourse,
  dialog,
  setDialog,
  onStateSaved,
  onConflict,
  leave,
}: {
  course: StaffCourse;
  snapshot: Snapshot;
  dirty: boolean;
  busy: boolean;
  setStatus: CourseMutation<"setStatus">;
  deleteCourse: CourseMutation<"deleteCourse">;
  dialog: "open" | "delete" | undefined;
  setDialog: (next: "open" | "delete" | undefined) => void;
  onStateSaved: (status: "draft" | "open", version: number) => void;
  onConflict: () => void;
  leave: () => void;
}) {
  const [name, set] = useState("");
  const cache = useQueryClient();
  const navigate = useNavigate();

  function state(status: "draft" | "open") {
    if (busy) {
      return;
    }

    setStatus.mutate(
      { courseId: course.id, status, expectedVersion: snapshot.version },
      {
        onSuccess: ({ version }) => {
          setDialog(undefined);
          onStateSaved(status, version);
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
    if (busy) {
      return;
    }

    deleteCourse.mutate(
      { courseId: course.id, name, expectedVersion: snapshot.version },
      {
        onSuccess: async () => {
          leave();
          await cache.invalidateQueries({ queryKey: rpc.list.key() });
          await navigate({ to: "/" });
          cache.removeQueries({ queryKey: details(course.id).queryKey });
          notifySuccess("Курс удалён");
        },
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
            <Button disabled={dirty || busy} onClick={() => setDialog("open")}>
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
              disabled={course.hasStudents || busy}
              loading={busy}
              onClick={() => state("draft")}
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
              disabled={busy}
              onClick={() => {
                set("");
                setDialog("delete");
              }}
            >
              Удалить курс
            </Button>
          </Stack>
        </>
      )}
      {dialog === "open" && (
        <Confirmation
          title="Открыть курс"
          opening
          delay
          busy={busy}
          cancel={() => setDialog(undefined)}
          confirm={() => state("open")}
        >
          Студенты получат доступ к содержимому курса
        </Confirmation>
      )}
      {dialog === "delete" && (
        <Confirmation
          title="Удалить курс"
          delay
          disabled={name.toLowerCase() !== snapshot.name.toLowerCase()}
          busy={busy}
          cancel={() => setDialog(undefined)}
          confirm={remove}
        >
          Все участники потеряют доступ. Восстановить курс нельзя. Введите название{" "}
          <strong>{snapshot.name}</strong>.
          <TextInput
            mt="md"
            label="Название курса для подтверждения"
            value={name}
            onChange={(e) => set(e.currentTarget.value)}
          />
        </Confirmation>
      )}
    </>
  );
}
