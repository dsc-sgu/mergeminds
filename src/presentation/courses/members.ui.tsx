import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ActionIcon,
  Box,
  Button,
  Checkbox,
  Group,
  Menu,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { DotsThreeIcon, TrashIcon } from "@phosphor-icons/react";
import { CourseConfirmation } from "./confirmation.ui.tsx";
import { useRemoveTeacher, useStudentMutations } from "./roster-mutations.ui.ts";
import { notifySuccess } from "./notices.ui.ts";
import {
  rosterQuery,
  type CourseInputs,
  type CourseOutputs,
  type StaffCourse,
} from "./client.ui.ts";
import { Groups } from "./groups.ui.tsx";

type CourseRoster = CourseOutputs["roster"];
type Teacher = CourseRoster["teachers"][number];
type Students = CourseRoster["students"];
type StudentRefs = CourseInputs["moveStudents"]["students"];

function studentRefs(rows: Students): StudentRefs | null {
  const [first, ...rest] = rows.map(({ id, groupId }) => ({ id, groupId }));

  return first ? [first, ...rest] : null;
}

function Person({ person }: { person: Teacher | Students[number] }) {
  return (
    <Box miw={0} style={{ overflowWrap: "anywhere" }}>
      <Text size="sm">{person.fullName}</Text>
      <Text size="xs" c="dimmed">
        {person.email}
      </Text>
    </Box>
  );
}

export function Members({
  course,
  section,
}: {
  course: StaffCourse;
  section: "students" | "teachers";
}) {
  const { data } = useSuspenseQuery(rosterQuery(course.id));

  if (section === "teachers") {
    return <Teachers course={course} teachers={data.teachers} />;
  }

  return <StudentTable id={course.id} roster={data} />;
}

function Teachers({ course, teachers }: { course: StaffCourse; teachers: Teacher[] }) {
  const [remove, set] = useState<Teacher>();
  const removeTeacher = useRemoveTeacher();

  return (
    <Stack maw={680}>
      <Title order={3}>Преподаватели</Title>
      {teachers.map((t) => (
        <Group
          key={t.id}
          style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}
          pb="sm"
        >
          <Person person={t} />
          <Text size="xs" c="dimmed">
            {t.role === "owner" ? "Владелец" : "Преподаватель"}
          </Text>
          {course.role === "owner" && t.role === "teacher" && (
            <ActionIcon
              aria-label={"Удалить преподавателя: " + t.fullName + " " + t.email}
              color="red"
              variant="subtle"
              disabled={removeTeacher.isPending}
              onClick={() => set(t)}
            >
              <TrashIcon size={17} />
            </ActionIcon>
          )}
        </Group>
      ))}
      {remove && (
        <CourseConfirmation
          title="Удалить преподавателя"
          busy={removeTeacher.isPending}
          cancel={() => set(undefined)}
          confirm={() => {
            if (removeTeacher.isPending) {
              return;
            }

            removeTeacher.mutate(
              { courseId: course.id, membershipId: remove.id },
              {
                onSettled: () => set(undefined),
                onSuccess: () => notifySuccess("Преподаватель удалён", "top-right"),
              },
            );
          }}
        >
          <Person person={remove} />
          <Text mt="md">Преподаватель потеряет доступ к курсу.</Text>
        </CourseConfirmation>
      )}
    </Stack>
  );
}

function StudentTable({ id, roster }: { id: bigint; roster: CourseRoster }) {
  const [filter, setFilter] = useState<bigint | null>(null);
  const [selection, setSelection] = useState<Students>([]);
  const [target, setTarget] = useState<string | null>(null);
  const [removal, ask] = useState<{ students: Students; bulk: boolean }>();

  const { moveStudents, removeStudents } = useStudentMutations();
  const busy = moveStudents.isPending || removeStudents.isPending;

  const { groups, students } = roster;
  const active = groups.some((g) => g.id === filter) ? filter : null;
  const visible = students.filter((s) => !active || s.groupId === active);

  const current = new Map(visible.map((s) => [s.id, s.groupId]));

  // Не уменьшаем выбор молча: при изменении хотя бы одного участия отменяем всё действие.
  if (selection.some((s) => current.get(s.id) !== s.groupId)) {
    clear();
  }

  const selected = new Set(selection.map((s) => s.id));
  const options = groups.map((g) => ({ value: String(g.id), label: g.name }));
  const names = new Map(groups.map((g) => [g.id, g.name]));

  function clear() {
    setSelection([]);
    setTarget(null);
    ask(undefined);
  }

  function toggle(student: Students[number]) {
    setSelection(
      selected.has(student.id)
        ? selection.filter((s) => s.id !== student.id)
        : [...selection, student],
    );
  }

  function move(rows: Students, to: bigint) {
    const items = studentRefs(rows);

    if (!items || busy) {
      return;
    }

    moveStudents.mutate(
      { courseId: id, students: items, targetGroupId: to },
      { onSettled: clear, onSuccess: () => notifySuccess("Перевод выполнен", "top-right") },
    );
  }

  function remove(rows: Students) {
    const items = studentRefs(rows);

    if (!items || busy) {
      return;
    }

    removeStudents.mutate(
      { courseId: id, students: items },
      { onSettled: clear, onSuccess: () => notifySuccess("Участие прекращено", "top-right") },
    );
  }

  return (
    <Stack className="course-surface" gap="lg" pb={selection.length ? "45dvh" : 0}>
      <Groups
        id={id}
        roster={roster}
        filter={active}
        choose={(value) => {
          setFilter(value);
          clear();
        }}
      />
      {visible.length === 0 ? (
        <Text c="dimmed">Студентов пока нет</Text>
      ) : (
        <Table.ScrollContainer minWidth={420}>
          <Table highlightOnHover verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={40}>
                  <Checkbox
                    aria-label="Выбрать всех в списке"
                    checked={selection.length === visible.length}
                    indeterminate={selection.length > 0 && selection.length < visible.length}
                    onChange={(e) => setSelection(e.currentTarget.checked ? visible : [])}
                  />
                </Table.Th>
                <Table.Th>Студент</Table.Th>
                <Table.Th>Подгруппа</Table.Th>
                <Table.Th w={40} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visible.map((student) => (
                <Table.Tr
                  key={student.id}
                  style={{ cursor: "pointer" }}
                  onClick={() => toggle(student)}
                >
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      aria-label={"Выбрать: " + student.fullName + " " + student.email}
                      checked={selected.has(student.id)}
                      onChange={() => toggle(student)}
                    />
                  </Table.Td>
                  <Table.Td>
                    <Person person={student} />
                  </Table.Td>
                  <Table.Td style={{ overflowWrap: "anywhere" }}>
                    {names.get(student.groupId)}
                  </Table.Td>
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    <Menu position="bottom-end">
                      <Menu.Target>
                        <ActionIcon
                          aria-label={"Действия: " + student.fullName + " " + student.email}
                          variant="subtle"
                          color="gray"
                          disabled={busy}
                        >
                          <DotsThreeIcon size={20} />
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        {groups
                          .filter((g) => g.id !== student.groupId)
                          .map((g) => (
                            <Menu.Item
                              key={g.id}
                              disabled={busy}
                              onClick={() => move([student], g.id)}
                            >
                              Перевести в «{g.name}»
                            </Menu.Item>
                          ))}
                        <Menu.Item
                          color="red"
                          disabled={busy}
                          onClick={() => ask({ students: [student], bulk: false })}
                        >
                          Исключить из курса
                        </Menu.Item>
                      </Menu.Dropdown>
                    </Menu>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {selection.length > 0 && (
        <Paper withBorder shadow="md" p="sm" className="course-bulk">
          <Group justify="space-between" gap="xs">
            <Group gap="xs">
              <Text size="sm">Выбрано: {selection.length}</Text>
              <Select
                w={180}
                aria-label="Целевая подгруппа"
                placeholder="Подгруппа"
                value={target}
                onChange={setTarget}
                data={options}
              />
              <Button
                disabled={!target || busy}
                loading={moveStudents.isPending}
                onClick={() => {
                  if (target) {
                    move(selection, BigInt(target));
                  }
                }}
              >
                Перевести
              </Button>
            </Group>
            <Group gap="xs">
              <Button
                variant="light"
                color="red"
                disabled={busy}
                onClick={() => ask({ students: selection, bulk: true })}
              >
                Исключить из курса
              </Button>
              <Button variant="default" disabled={busy} onClick={clear}>
                Сбросить
              </Button>
            </Group>
          </Group>
        </Paper>
      )}
      {removal && (
        <CourseConfirmation
          title="Исключить из курса"
          delay={removal.bulk}
          busy={busy}
          cancel={() => ask(undefined)}
          confirm={() => remove(removal.students)}
        >
          <Stack mah="40dvh" style={{ overflow: "auto" }}>
            {removal.students.map((s) => (
              <Person person={s} key={s.id} />
            ))}
          </Stack>
          <Text mt="md">Доступ к курсу закроется. Учебные данные сохранятся.</Text>
        </CourseConfirmation>
      )}
    </Stack>
  );
}
