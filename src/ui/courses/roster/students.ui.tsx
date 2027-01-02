import { PrototypeActions } from "./prototype-context.ui.ts";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Menu,
  Paper,
  Select,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { CourseConfirmation } from "../shared/confirmation.ui.tsx";
import { useStudentMutations } from "./roster-mutations.ui.ts";
import { notifySuccess } from "../shared/notices.ui.ts";
import { rosterQuery, type CourseOutputs } from "../client.ui.ts";
import { type GroupFilterValue, useStudentSelection } from "./student-selection.ui.ts";
import { MemberIdentity } from "./member-identity.ui.tsx";
import { Groups } from "./groups.ui.tsx";

type CourseRoster = CourseOutputs["roster"];
type StudentRows = CourseRoster["students"];

function getStudentGroupPairs(rows: StudentRows) {
  return rows.map(({ id, groupId }) => ({ id, groupId }));
}

type GroupFilter = {
  groupId: GroupFilterValue;
  onGroupSelect: (groupId: GroupFilterValue) => void;
};

export function Students({ courseId, groupId, onGroupSelect }: GroupFilter & { courseId: bigint }) {
  const { data: roster } = useSuspenseQuery(rosterQuery(courseId));
  const { moveStudents, removeStudents } = useStudentMutations();
  const isPending = moveStudents.isPending || removeStudents.isPending;
  const activeGroupId = roster.groups.some((group) => group.id === groupId) ? groupId : "all";

  function move(rows: StudentRows, to: bigint, clearSelection: () => void) {
    const items = getStudentGroupPairs(rows);

    if (!items.length || isPending) {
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

  function remove(rows: StudentRows, clearSelection: () => void, closeDialog: () => void) {
    const items = getStudentGroupPairs(rows);

    if (!items.length || isPending) {
      return;
    }

    removeStudents.mutate(
      { courseId, students: items },
      {
        onSuccess: () => {
          clearSelection();
          notifySuccess("Участие прекращено");
        },
        onError: closeDialog,
      },
    );
  }

  return (
    <StudentsView
      courseId={courseId}
      roster={roster}
      groupId={activeGroupId}
      onGroupSelect={onGroupSelect}
      isPending={isPending}
      isMoving={moveStudents.isPending}
      onMove={move}
      onRemove={remove}
    />
  );
}

export function StudentsView({
  courseId,
  roster,
  groupId,
  onGroupSelect,
  ...operations
}: GroupFilter & { courseId: bigint } & Omit<StudentListProps, "activeGroupId">) {
  const activeGroupId = groupId;

  return (
    <Stack className="course-students" gap="lg">
      <Groups
        courseId={courseId}
        roster={roster}
        activeGroupId={activeGroupId}
        onGroupSelect={onGroupSelect}
      />
      <StudentList key={groupId} roster={roster} activeGroupId={activeGroupId} {...operations} />
    </Stack>
  );
}

type StudentListProps = {
  roster: CourseRoster;
  activeGroupId: GroupFilterValue;
  isPending: boolean;
  isMoving: boolean;
  onMove: (rows: StudentRows, to: bigint, clearSelection: () => void) => void;
  onRemove: (rows: StudentRows, clearSelection: () => void, closeDialog: () => void) => void;
};

function StudentList({
  roster,
  activeGroupId,
  isPending,
  isMoving,
  onMove,
  onRemove,
}: StudentListProps) {
  const {
    table,
    transfer,
    selectedStudents,
    studentsToRemove,
    setStudentsToRemove,
    clearSelection,
  } = useStudentSelection(roster, activeGroupId, isPending);

  function closeDialog() {
    setStudentsToRemove(undefined);
  }

  return (
    <>
      <StudentTable
        {...table}
        groups={roster.groups}
        isPending={isPending}
        move={(rows, to) => onMove(rows, to, clearSelection)}
        onRemove={setStudentsToRemove}
      />
      {table.visible.length > 0 && (
        <StudentBulkActions
          {...transfer}
          count={table.selection.size}
          isPending={isPending}
          isMoving={isMoving}
          onMove={(to) => onMove(selectedStudents, to, clearSelection)}
          onRemove={() => setStudentsToRemove(selectedStudents)}
          onClear={clearSelection}
        />
      )}
      {studentsToRemove && (
        <RemoveStudentsDialog
          students={studentsToRemove}
          isPending={isPending}
          onCancel={closeDialog}
          onConfirm={() => onRemove(studentsToRemove, clearSelection, closeDialog)}
        />
      )}
    </>
  );
}

function useVirtualStudentRows(visible: StudentRows) {
  const body = useRef<HTMLTableSectionElement>(null);
  const [margin, setMargin] = useState(0);
  // oxlint-disable-next-line react/incompatible-library -- React Compiler не используется. При его подключении пересмотреть.
  const virtual = useVirtualizer({
    count: visible.length,
    getScrollElement: () => body.current?.closest<HTMLElement>(".mm-root") ?? null,
    // До замера учитываем возможный перенос имени и почты на несколько строк.
    estimateSize: () => 110,
    getItemKey: (i) => String(visible[i].id),
    overscan: 5,
    scrollMargin: margin,
    initialRect: { width: window.innerWidth, height: window.innerHeight },
  });

  useLayoutEffect(() => {
    const el = body.current;
    const scroll = el?.closest<HTMLElement>(".mm-root");

    if (!el || !scroll) {
      return;
    }

    let width = el.offsetWidth;
    const measure = () => {
      if (el.offsetWidth !== width) {
        width = el.offsetWidth;
        virtual.measure();
      }

      setMargin(
        el.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop,
      );
    };

    measure();

    // Блоки над таблицей могут перенестись на новую строку без изменения окна.
    let frame: number;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    const page = el.closest(".course-page");

    observer.observe(el);
    if (page) {
      observer.observe(page);
    }

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [visible.length, virtual]);

  const items = virtual.getVirtualItems();
  const top = (items[0]?.start ?? margin) - margin;
  const bottom = virtual.getTotalSize() - ((items.at(-1)?.end ?? margin) - margin);

  return { body, items, top, bottom, measureElement: virtual.measureElement };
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
  const demo = useContext(PrototypeActions);
  const { body, items, top, bottom, measureElement } = useVirtualStudentRows(visible);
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
        <Table.Tbody ref={body}>
          {top > 0 && <tr aria-hidden="true" style={{ height: top }} />}
          {items.map(({ index }) => {
            const student = visible[index];

            return (
              <Table.Tr
                data-index={index}
                ref={measureElement}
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
                <Table.Td style={{ overflowWrap: "anywhere" }}>
                  {names.get(student.groupId)}
                </Table.Td>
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
                      {demo?.promote && (
                        <Menu.Item onClick={() => demo.promote?.(student.email)}>
                          Назначить преподавателем
                          <Text size="xs" c="dimmed">
                            Покинет подгруппу и получит права преподавателя
                          </Text>
                        </Menu.Item>
                      )}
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
                        onClick={() => onRemove([student])}
                      >
                        Исключить из курса
                        {demo && (
                          <Text size="xs" c="dimmed">
                            Сможет вернуться по ссылке
                          </Text>
                        )}
                      </Menu.Item>
                      {demo && (
                        <Menu.Item color="red" onClick={() => demo.block(student.email)}>
                          Заблокировать
                          <Text size="xs" c="dimmed">
                            Не сможет вернуться до разблокировки
                          </Text>
                        </Menu.Item>
                      )}
                    </Menu.Dropdown>
                  </Menu>
                </Table.Td>
              </Table.Tr>
            );
          })}
          {bottom > 0 && <tr aria-hidden="true" style={{ height: bottom }} />}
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
  const demo = useContext(PrototypeActions);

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
      <Text mt="md">
        Доступ к курсу закроется. Учебные данные сохранятся.
        {demo && " Вернуться можно по действующей ссылке."}
      </Text>
    </CourseConfirmation>
  );
}
