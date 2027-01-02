import {
  Affix,
  Alert,
  Button,
  Checkbox,
  Drawer,
  Fieldset,
  Group,
  NumberInput,
  Select,
  Stack,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { rosterQuery, type CourseOutputs } from "../src/ui/courses/client.ui.ts";
import { courses, generateStudents } from "./courses.browser.ts";
import { configureNetwork, currentNetwork } from "./network.browser.ts";
import { SettingsTools } from "./settings.browser.tsx";
import { courseFromPath, MAX_STUDENTS, operations, type Operation } from "./protocol.ts";

export function DevTools() {
  const [opened, { open, close }] = useDisclosure();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const courseId = courseFromPath(path);

  if (courseId === null) {
    return null;
  }

  return (
    <>
      <Affix position={{ bottom: 16, right: 16 }}>
        <Button size="compact-md" variant="default" onClick={open}>
          DevTools
        </Button>
      </Affix>
      <Drawer
        opened={opened}
        onClose={close}
        position="right"
        title={`DevTools · курс #${courseId}`}
      >
        {opened && (
          <CourseTools
            key={String(courseId)}
            courseId={courseId}
            initialTab={path.endsWith("/settings") ? "settings" : "students"}
          />
        )}
      </Drawer>
    </>
  );
}

function CourseTools({ courseId, initialTab }: { courseId: bigint; initialTab: string }) {
  const [tab, setTab] = useState<string | null>(initialTab);
  const showRoster = tab !== "settings";
  const { refetch: refreshCourseRoster } = useQuery({ ...rosterQuery(courseId), enabled: false });
  const roster = useQuery({
    queryKey: ["mm-devtools", String(courseId)],
    queryFn: () => courses.roster(courseId),
    enabled: showRoster,
    retry: false,
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  async function run(action: () => Promise<unknown>, refreshPanel = true) {
    setBusy(true);
    setFeedback(undefined);

    try {
      await action();

      if (refreshPanel) {
        await roster.refetch({ throwOnError: true });
      }

      setFeedback({ text: "Готово", error: false });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : String(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack>
      {showRoster && (
        <Button
          variant="light"
          disabled={busy}
          onClick={() => void run(() => refreshCourseRoster({ throwOnError: true }), false)}
        >
          Обновить состав курса
        </Button>
      )}
      {showRoster && feedback && (
        <Alert role="status" color={feedback.error ? "red" : "green"}>
          {feedback.text}
        </Alert>
      )}
      <Tabs value={tab} onChange={setTab}>
        <Tabs.List>
          <Tabs.Tab value="students">Студенты</Tabs.Tab>
          <Tabs.Tab value="groups">Подгруппы</Tabs.Tab>
          <Tabs.Tab value="settings">Настройки</Tabs.Tab>
          <Tabs.Tab value="network">Сеть</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="students" pt="md">
          {roster.data && (
            <StudentTools courseId={courseId} roster={roster.data} run={run} busy={busy} />
          )}
        </Tabs.Panel>
        <Tabs.Panel value="groups" pt="md">
          {roster.data && (
            <GroupTools courseId={courseId} roster={roster.data} run={run} busy={busy} />
          )}
        </Tabs.Panel>
        <Tabs.Panel value="settings" pt="md">
          {tab === "settings" && <SettingsTools courseId={courseId} />}
        </Tabs.Panel>
        <Tabs.Panel value="network" pt="md">
          <NetworkTools courseId={courseId} />
        </Tabs.Panel>
      </Tabs>
      {showRoster && roster.isPending && <Text>Загрузка состава…</Text>}
      {showRoster && roster.isError && <Alert color="red">{roster.error.message}</Alert>}
    </Stack>
  );
}

type EditorProps = {
  courseId: bigint;
  roster: CourseOutputs["roster"];
  run: (action: () => Promise<unknown>) => Promise<void>;
  busy: boolean;
};

function StudentTools({ courseId, roster, run, busy }: EditorProps) {
  const [studentId, setStudent] = useState<string | null>(null);
  const [groupId, setGroup] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | string>(10);
  const student = roster.students.find(({ id }) => String(id) === studentId);
  const group = roster.groups.find(({ id }) => String(id) === groupId);

  function changeMembership(target?: bigint) {
    if (!student) {
      return;
    }

    const input = {
      courseId,
      students: [{ id: student.id, groupId: student.groupId, version: student.version }],
    };

    void run(() =>
      target === undefined
        ? courses.removeStudents(input)
        : courses.moveStudents({ ...input, targetGroupId: target }),
    );
  }

  return (
    <Stack>
      <Select
        label="Студент"
        searchable
        value={studentId}
        onChange={setStudent}
        data={roster.students.map(({ id, fullName, email }) => ({
          value: String(id),
          label: `${fullName} · ${email}`,
        }))}
      />
      <Select
        label="Целевая подгруппа"
        value={groupId}
        onChange={setGroup}
        data={roster.groups.map(({ id, name }) => ({ value: String(id), label: name }))}
      />
      <Group>
        <Button
          disabled={busy || !student || !group || student.groupId === group.id}
          onClick={() => changeMembership(group?.id)}
        >
          Перевести
        </Button>
        <Button
          color="red"
          variant="light"
          disabled={busy || !student}
          onClick={() => changeMembership()}
        >
          Исключить
        </Button>
      </Group>
      <Fieldset legend="Тестовые студенты">
        <Stack>
          <NumberInput
            label="Количество"
            min={1}
            max={MAX_STUDENTS}
            allowDecimal={false}
            value={amount}
            onChange={setAmount}
          />
          <Button
            disabled={busy || !groupId || !group || typeof amount !== "number"}
            onClick={() => void run(() => generateStudents(courseId, groupId!, Number(amount)))}
          >
            Добавить в целевую подгруппу
          </Button>
        </Stack>
      </Fieldset>
    </Stack>
  );
}

function GroupTools({ courseId, roster, run, busy }: EditorProps) {
  const [group, setGroup] = useState<CourseOutputs["roster"]["groups"][number]>();
  const [name, setName] = useState("");

  function changeGroup(action: () => Promise<unknown>) {
    void run(async () => {
      await action();

      setGroup(undefined);
      setName("");
    });
  }

  return (
    <Stack>
      <Button disabled={busy} onClick={() => void run(() => courses.addGroup({ courseId }))}>
        Создать подгруппу
      </Button>
      <Select
        label="Подгруппа"
        data={roster.groups.map(({ id, name }) => ({ value: String(id), label: name }))}
        value={group ? String(group.id) : null}
        onChange={(id) => {
          const selected = roster.groups.find((item) => String(item.id) === id);

          setGroup(selected);
          setName(selected?.name ?? "");
        }}
      />
      <TextInput
        label="Новое название"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
      />
      <Group>
        <Button
          disabled={busy || !group || name.trim() === ""}
          onClick={() =>
            group &&
            changeGroup(() =>
              courses.renameGroup({
                courseId,
                expectedVersion: group.version,
                groupId: group.id,
                name,
              }),
            )
          }
        >
          Переименовать
        </Button>
        <Button
          color="red"
          variant="light"
          disabled={busy || !group}
          onClick={() =>
            group &&
            changeGroup(() =>
              courses.deleteGroup({ courseId, expectedVersion: group.version, groupId: group.id }),
            )
          }
        >
          Удалить подгруппу
        </Button>
      </Group>
    </Stack>
  );
}

function NetworkTools({ courseId }: { courseId: bigint }) {
  const active = currentNetwork(courseId);
  const [operation, setOperation] = useState<Operation>(active?.operation ?? "moveStudents");
  const [delay, setDelay] = useState<number | string>(active?.delay ?? 1500);
  const [error, setError] = useState(active?.error ?? false);
  const [status, setStatus] = useState(active ? `Активно для ${active.operation}` : "");

  return (
    <Stack>
      <Select
        label="RPC приложения"
        allowDeselect={false}
        data={[...operations]}
        value={operation}
        onChange={(value) => setOperation(value as Operation)}
      />
      <NumberInput
        label="Задержка, мс"
        min={0}
        max={10000}
        allowDecimal={false}
        value={delay}
        onChange={setDelay}
      />
      <Checkbox
        label="Ответить ошибкой HTTP 500"
        checked={error}
        onChange={(event) => setError(event.currentTarget.checked)}
      />
      <Group>
        <Button
          disabled={typeof delay !== "number" || delay < 0 || delay > 10000}
          onClick={() => {
            configureNetwork({ courseId, operation, delay: Number(delay), error });
            setStatus(`Активно для ${operation}`);
          }}
        >
          Применить
        </Button>
        <Button
          variant="light"
          onClick={() => {
            configureNetwork(undefined);
            setStatus("Правило сброшено");
          }}
        >
          Сбросить
        </Button>
      </Group>
      {status && <Text role="status">{status}</Text>}
    </Stack>
  );
}
