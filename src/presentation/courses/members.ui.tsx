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
import { type GroupFilterValue, useStudentSelection } from "./student-selection.ui.ts";
import { Groups } from "./groups.ui.tsx";

type CourseRoster = CourseOutputs["roster"];
type Teacher = CourseRoster["teachers"][number];
type StudentRows = CourseRoster["students"];

type StudentRefs = CourseInputs["moveStudents"]["students"];

function studentRefs(rows: StudentRows): StudentRefs | null {
  const [first, ...rest] = rows.map(({ id, groupId }) => ({ id, groupId }));

  return first ? [first, ...rest] : null;
}

function MemberIdentity({ person }: { person: Teacher | StudentRows[number] }) {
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
  groupId: GroupFilterValue;
  onGroupSelect: (groupId: GroupFilterValue) => void;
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
    <Students
      key={course.id}
      courseId={course.id}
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

function Students({
  courseId,
  roster,
  groupId,
  onGroupSelect,
}: GroupFilter & { courseId: bigint; roster: CourseRoster }) {
  const { moveStudents, removeStudents } = useStudentMutations();
  const isPending = moveStudents.isPending || removeStudents.isPending;
  const {
    activeGroupId,
    table,
    transfer,
    selectedStudents,
    studentsToRemove,
    setStudentsToRemove,
    clearSelection,
  } = useStudentSelection(roster, groupId, isPending);

  function move(rows: StudentRows, to: bigint) {
    const items = studentRefs(rows);

    if (!items || isPending) {
      return;
    }

    moveStudents.mutate(
      { courseId, students: items, targetGroupId: to },
      {
        onSuccess: () => {
          clearSelection();
          notifySuccess("Перевод выполнен");
        },
      },
    );
  }

  function remove(rows: StudentRows) {
    const items = studentRefs(rows);

    if (!items || isPending) {
      return;
    }

    removeStudents.mutate(
      { courseId, students: items },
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
    <Stack className="course-students" gap="lg">
      <Groups
        courseId={courseId}
        roster={roster}
        activeGroupId={activeGroupId}
        onGroupSelect={onGroupSelect}
      />
      <StudentTable
        {...table}
        groups={roster.groups}
        isPending={isPending}
        move={move}
        onRemove={setStudentsToRemove}
      />
      {table.visible.length > 0 && (
        <StudentBulkActions
          {...transfer}
          count={table.selection.size}
          isPending={isPending}
          isMoving={moveStudents.isPending}
          onMove={(to) => move(selectedStudents, to)}
          onRemove={() => setStudentsToRemove(selectedStudents)}
          onClear={clearSelection}
        />
      )}
      {studentsToRemove && (
        <RemoveStudentsDialog
          students={studentsToRemove}
          isPending={isPending}
          onCancel={() => setStudentsToRemove(undefined)}
          onConfirm={() => remove(studentsToRemove)}
        />
      )}
    </Stack>
  );
}

function StudentTable({
  visible,
  groups,
  selection,
  toggle,
  toggleAll,
  isPending,
  move,
  onRemove,
}: {
  visible: StudentRows;
  groups: CourseRoster["groups"];
  selection: ReadonlyMap<bigint, bigint>;
  toggle: (student: StudentRows[number]) => void;
  toggleAll: (checked: boolean) => void;
  isPending: boolean;
  move: (students: StudentRows, groupId: bigint) => void;
  onRemove: (students: StudentRows) => void;
}) {
  const names = new Map(groups.map((group) => [group.id, group.name]));

  return visible.length === 0 ? (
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
              className="course-student-row"
              onClick={() => toggle(student)}
            >
              <Table.Td>
                <Checkbox
                  aria-label={"Выбрать: " + student.fullName + " " + student.email}
                  checked={selection.has(student.id)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => toggle(student)}
                />
              </Table.Td>
              <Table.Td>
                <MemberIdentity person={student} />
              </Table.Td>
              <Table.Td style={{ overflowWrap: "anywhere" }}>{names.get(student.groupId)}</Table.Td>
              <Table.Td>
                <Menu position="bottom-end">
                  <Menu.Target>
                    <ActionIcon
                      onClick={(e) => e.stopPropagation()}
                      aria-label={"Действия: " + student.fullName + " " + student.email}
                      variant="subtle"
                      color="gray"
                      disabled={isPending}
                    >
                      <DotsThreeIcon size={20} />
                    </ActionIcon>
                  </Menu.Target>
                  <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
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
                    <Menu.Item color="red" disabled={isPending} onClick={() => onRemove([student])}>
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
  );
}

function StudentBulkActions({
  count,
  targets,
  targetGroupId,
  onTargetChange,
  isPending,
  isMoving,
  onMove,
  onRemove,
  onClear,
}: {
  count: number;
  targets: CourseRoster["groups"];
  targetGroupId: bigint | null;
  onTargetChange: (id: bigint | null) => void;
  isPending: boolean;
  isMoving: boolean;
  onMove: (id: bigint) => void;
  onRemove: () => void;
  onClear: () => void;
}) {
  const options = targets.map(({ id, name }) => ({ value: id, label: name }));

  return (
    <Paper withBorder shadow="md" p="sm" className="course-bulk" inert={count === 0}>
      <Group justify="space-between" gap="xs">
        <Group gap="xs">
          <Text size="sm">Выбрано: {count}</Text>
          <Select<bigint>
            key={count === 0 ? "empty" : "selected"}
            w={180}
            aria-label="Целевая подгруппа"
            placeholder="Подгруппа"
            value={targetGroupId}
            onChange={onTargetChange}
            data={options}
            disabled={options.length === 0 || isPending}
          />
          <Button
            disabled={targetGroupId === null || isPending}
            loading={isMoving}
            onClick={() => {
              if (targetGroupId !== null) {
                onMove(targetGroupId);
              }
            }}
          >
            Перевести
          </Button>
        </Group>
        <Group gap="xs">
          <Button variant="light" color="red" disabled={isPending} onClick={onRemove}>
            Исключить из курса
          </Button>
          <Button variant="default" disabled={isPending} onClick={onClear}>
            Сбросить
          </Button>
        </Group>
      </Group>
    </Paper>
  );
}

function RemoveStudentsDialog({
  students,
  isPending,
  onCancel,
  onConfirm,
}: {
  students: StudentRows;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <CourseConfirmation
      title="Исключить из курса"
      isPending={isPending}
      cancel={onCancel}
      confirm={onConfirm}
    >
      <Stack mah="40dvh" style={{ overflow: "auto" }}>
        {students.map((s) => (
          <MemberIdentity person={s} key={s.id} />
        ))}
      </Stack>
      <Text mt="md">Доступ к курсу закроется. Учебные данные сохранятся.</Text>
    </CourseConfirmation>
  );
}
