import { useEffect, useState } from "react";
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
import { notifySuccess, notifySelectionCleared } from "./notices.ui.ts";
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
type StudentSelection = Map<bigint, bigint>;
type StudentRefs = CourseInputs["moveStudents"]["students"];

function studentRefs(rows: Students): StudentRefs | null {
  const [first, ...rest] = rows.map(({ id, groupId }) => ({ id, groupId }));

  return first ? [first, ...rest] : null;
}

function MemberIdentity({ person }: { person: Teacher | Students[number] }) {
  return (
    <Box miw={0} style={{ overflowWrap: "anywhere" }}>
      <Text size="sm">{person.fullName}</Text>
      <Text size="xs" c="dimmed">
        {person.email}
      </Text>
    </Box>
  );
}

type GroupFilter = {
  groupId: bigint | null;
  onGroupSelect: (groupId: bigint | null) => void;
};

export function Members({
  course,
  section,
  groupId,
  onGroupSelect,
}: GroupFilter & {
  course: StaffCourse;
  section: "students" | "teachers";
}) {
  const { data } = useSuspenseQuery(rosterQuery(course.id));

  if (section === "teachers") {
    return <Teachers course={course} teachers={data.teachers} />;
  }

  return (
    <StudentTable
      key={groupId ?? "all"}
      id={course.id}
      roster={data}
      groupId={groupId}
      onGroupSelect={onGroupSelect}
    />
  );
}

function Teachers({ course, teachers }: { course: StaffCourse; teachers: Teacher[] }) {
  const [teacherToRemove, setTeacherToRemove] = useState<Teacher>();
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
          <MemberIdentity person={t} />
          <Text size="xs" c="dimmed">
            {t.role === "owner" ? "Владелец" : "Преподаватель"}
          </Text>
          {course.role === "owner" && t.role === "teacher" && (
            <ActionIcon
              aria-label={"Удалить преподавателя: " + t.fullName + " " + t.email}
              color="red"
              variant="subtle"
              disabled={removeTeacher.isPending}
              onClick={() => setTeacherToRemove(t)}
            >
              <TrashIcon size={17} />
            </ActionIcon>
          )}
        </Group>
      ))}
      {teacherToRemove && (
        <CourseConfirmation
          title="Удалить преподавателя"
          isPending={removeTeacher.isPending}
          cancel={() => setTeacherToRemove(undefined)}
          confirm={() => {
            if (removeTeacher.isPending) {
              return;
            }

            removeTeacher.mutate(
              { courseId: course.id, membershipId: teacherToRemove.id },
              {
                onSettled: () => setTeacherToRemove(undefined),
                onSuccess: () => notifySuccess("Преподаватель удалён"),
              },
            );
          }}
        >
          <MemberIdentity person={teacherToRemove} />
          <Text mt="md">Преподаватель потеряет доступ к курсу.</Text>
        </CourseConfirmation>
      )}
    </Stack>
  );
}

function StudentTable({
  id,
  roster,
  groupId,
  onGroupSelect,
}: GroupFilter & { id: bigint; roster: CourseRoster }) {
  const [selectionState, setSelection] = useState<StudentSelection | "invalidated">(
    () => new Map(),
  );
  const [targetGroupId, setTargetGroupId] = useState<string | null>(null);
  const [studentsToRemove, setStudentsToRemove] = useState<Students>();

  const { moveStudents, removeStudents } = useStudentMutations();
  const isPending = moveStudents.isPending || removeStudents.isPending;

  const { groups, students } = roster;
  const activeGroupId = groups.some((group) => group.id === groupId) ? groupId : null;
  const visible = students.filter((s) => !activeGroupId || s.groupId === activeGroupId);

  const selection = selectionState === "invalidated" ? new Map<bigint, bigint>() : selectionState;
  const selectedStudents = visible.filter((student) => selection.has(student.id));
  const isSelectionStale =
    selectedStudents.length !== selection.size ||
    selectedStudents.some((student) => selection.get(student.id) !== student.groupId);

  const sourceGroupIds = new Set(selection.values());
  const options = groups
    .filter((group) => !sourceGroupIds.has(group.id))
    .map((g) => ({ value: String(g.id), label: g.name }));
  const names = new Map(groups.map((g) => [g.id, g.name]));

  if (targetGroupId && !options.some((option) => option.value === targetGroupId)) {
    setTargetGroupId(null);
  }

  function clearSelection(reason?: "invalidated") {
    setSelection(reason ?? new Map());
    setTargetGroupId(null);
    setStudentsToRemove(undefined);
  }

  // Собственная мутация обновляет состав до вызова onSuccess. Дожидаемся её результата.
  if (isSelectionStale && !isPending) {
    clearSelection("invalidated");
  }

  useEffect(() => {
    if (selectionState === "invalidated") {
      notifySelectionCleared();
    }
  }, [selectionState]);

  function toggleAll(checked: boolean) {
    const rows = checked ? visible : [];

    setSelection(new Map(rows.map(({ id, groupId }) => [id, groupId])));
  }

  function toggle(student: Students[number]) {
    const next = new Map(selection);

    if (next.has(student.id)) {
      next.delete(student.id);
    } else {
      next.set(student.id, student.groupId);
    }

    setSelection(next);
  }

  function move(rows: Students, to: bigint) {
    const items = studentRefs(rows);

    if (!items || isPending) {
      return;
    }

    moveStudents.mutate(
      { courseId: id, students: items, targetGroupId: to },
      {
        onSuccess: () => {
          clearSelection();
          notifySuccess("Перевод выполнен");
        },
      },
    );
  }

  function remove(rows: Students) {
    const items = studentRefs(rows);

    if (!items || isPending) {
      return;
    }

    removeStudents.mutate(
      { courseId: id, students: items },
      {
        onSuccess: () => {
          clearSelection();
          notifySuccess("Участие прекращено");
        },
        onError: () => setStudentsToRemove(undefined),
      },
    );
  }

  return (
    <Stack className="course-surface" gap="lg" pb={selection.size ? "45dvh" : 0}>
      <Groups id={id} roster={roster} activeGroupId={activeGroupId} onGroupSelect={onGroupSelect} />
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
                    checked={selection.size === visible.length}
                    indeterminate={selection.size > 0 && selection.size < visible.length}
                    onChange={(e) => toggleAll(e.currentTarget.checked)}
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
                      checked={selection.has(student.id)}
                      onChange={() => toggle(student)}
                    />
                  </Table.Td>
                  <Table.Td>
                    <MemberIdentity person={student} />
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
                          disabled={isPending}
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
                              disabled={isPending}
                              onClick={() => move([student], g.id)}
                            >
                              Перевести в «{g.name}»
                            </Menu.Item>
                          ))}
                        <Menu.Item
                          color="red"
                          disabled={isPending}
                          onClick={() => setStudentsToRemove([student])}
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
      {selection.size > 0 && (
        <Paper withBorder shadow="md" p="sm" className="course-bulk">
          <Group justify="space-between" gap="xs">
            <Group gap="xs">
              <Text size="sm">Выбрано: {selection.size}</Text>
              <Select
                w={180}
                aria-label="Целевая подгруппа"
                placeholder="Подгруппа"
                value={targetGroupId}
                onChange={setTargetGroupId}
                data={options}
                disabled={options.length === 0 || isPending}
              />
              <Button
                disabled={!targetGroupId || isPending}
                loading={moveStudents.isPending}
                onClick={() => {
                  if (targetGroupId) {
                    move(selectedStudents, BigInt(targetGroupId));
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
                disabled={isPending}
                onClick={() => setStudentsToRemove(selectedStudents)}
              >
                Исключить из курса
              </Button>
              <Button variant="default" disabled={isPending} onClick={() => clearSelection()}>
                Сбросить
              </Button>
            </Group>
          </Group>
        </Paper>
      )}
      {studentsToRemove && (
        <CourseConfirmation
          title="Исключить из курса"
          isPending={isPending}
          cancel={() => setStudentsToRemove(undefined)}
          confirm={() => remove(studentsToRemove)}
        >
          <Stack mah="40dvh" style={{ overflow: "auto" }}>
            {studentsToRemove.map((s) => (
              <MemberIdentity person={s} key={s.id} />
            ))}
          </Stack>
          <Text mt="md">Доступ к курсу закроется. Учебные данные сохранятся.</Text>
        </CourseConfirmation>
      )}
    </Stack>
  );
}
