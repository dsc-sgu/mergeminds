import { Alert, Button, Group, Select, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { schemaResolver, useForm } from "@mantine/form";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settings, type Settings } from "../src/domain/courses/course.shared.ts";
import {
  courseQuery,
  type CourseInputs,
  type ManageableCourse,
} from "../src/presentation/courses/client.ui.ts";
import { courses } from "./courses.browser.ts";

export function SettingsTools({ courseId }: { courseId: bigint }) {
  const cache = useQueryClient();
  const queryKey = ["mm-devtools", "settings", String(courseId)];
  const server = useQuery({
    queryKey,
    queryFn: () => courses.get(courseId),
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
  const app = useQuery({ ...courseQuery(courseId), enabled: false });
  const save = useMutation({
    mutationFn: (input: CourseInputs["saveSettings"]) => courses.saveSettings(input),
    onSuccess: () => cache.invalidateQueries({ queryKey }),
  });

  const course = server.data;
  const busy = save.isPending || server.isFetching;

  return (
    <Stack>
      <Text size="sm">
        Изменения запишутся в БД от вашего имени. Основная форма останется на прежней версии.
      </Text>
      {server.isError && <Alert color="red">Не удалось прочитать настройки курса.</Alert>}
      {course?.role === "student" && <Alert color="orange">Нужны права преподавателя.</Alert>}
      {course && course.role !== "student" && (
        <>
          <Group justify="space-between">
            <Text>Сервер · v{course.version}</Text>
            {app.data && app.data.role !== "student" && (
              <Text>Кэш приложения · v{app.data.version}</Text>
            )}
          </Group>
          <SettingsForm
            key={course.version}
            course={course}
            busy={busy}
            onSave={(values) =>
              save.mutate({ courseId, expectedVersion: course.version, settings: values })
            }
          />
        </>
      )}
      {save.isSuccess && (
        <Alert color="green">
          Сохранена версия {save.data.version}. Закройте панель и сохраните черновик в настройках
          курса.
        </Alert>
      )}
      {save.isError && (
        <Alert color="red">
          {save.error instanceof ORPCError && save.error.code === "STALE_COURSE"
            ? "Курс уже изменился. Перечитайте настройки с сервера."
            : save.error.message}
        </Alert>
      )}
      <Button
        variant="default"
        disabled={busy}
        onClick={() => {
          save.reset();
          void server.refetch();
        }}
      >
        Перечитать настройки с сервера
      </Button>
      <Button variant="light" disabled={busy || app.isFetching} onClick={() => void app.refetch()}>
        Обновить кэш приложения
      </Button>
      {app.isRefetchError && <Alert color="red">Не удалось обновить кэш приложения.</Alert>}
    </Stack>
  );
}

function SettingsForm({
  course,
  busy,
  onSave,
}: {
  course: ManageableCourse;
  busy: boolean;
  onSave: (values: Settings) => void;
}) {
  const form = useForm<Settings>({
    mode: "controlled",
    initialValues: {
      name: course.name,
      description: course.description,
      emoji: settings.shape.emoji.parse(course.emoji),
    },
    validate: schemaResolver(settings, { sync: true }),
  });

  return (
    <form onSubmit={form.onSubmit(onSave)}>
      <Stack gap="xs">
        <TextInput label="Название на сервере" disabled={busy} {...form.getInputProps("name")} />
        <Textarea
          label="Описание на сервере"
          minRows={3}
          disabled={busy}
          {...form.getInputProps("description")}
        />
        <Select
          label="Эмодзи"
          data={settings.shape.emoji.options}
          allowDeselect={false}
          disabled={busy}
          {...form.getInputProps("emoji")}
        />
        <Button type="submit" disabled={busy}>
          {form.isDirty() ? "Сохранить на сервере" : "Только повысить версию"}
        </Button>
      </Stack>
    </form>
  );
}
