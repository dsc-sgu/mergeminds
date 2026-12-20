import { useState } from "react";
import { ORPCError } from "@orpc/client";
import { ActionIcon, Button, Group, Popover, TextInput, Tooltip } from "@mantine/core";
import { PencilIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { groupName } from "../../domain/courses/course.shared.ts";
import type { CourseOutputs } from "./client.ui.ts";
import { useGroupMutations } from "./roster-mutations.ui.ts";
import { notifySuccess } from "./notices.ui.ts";

type CourseRoster = CourseOutputs["roster"];
type GroupData = CourseRoster["groups"][number];
type RenameMutation = ReturnType<typeof useGroupMutations>["renameGroup"];
type Props = {
  id: bigint;
  roster: CourseRoster;
  filter: bigint | null;
  choose: (value: bigint | null) => void;
};
export function Groups({ id, roster, filter, choose }: Props) {
  const { addGroup, renameGroup, deleteGroup } = useGroupMutations();
  const busy = addGroup.isPending || renameGroup.isPending || deleteGroup.isPending;

  return (
    <Group gap="xs">
      <Group gap={0} className="course-group" data-active={!filter}>
        <Button
          variant="transparent"
          color="gray"
          size="compact-sm"
          h={34}
          aria-pressed={!filter}
          onClick={() => choose(null)}
        >
          Все подгруппы
        </Button>
      </Group>
      {roster.groups.map((group) => {
        let reason = "";

        if (roster.groups.length === 1) {
          reason = "Нельзя удалить последнюю подгруппу";
        }

        if (roster.students.some((s) => s.groupId === group.id)) {
          reason = "В подгруппе есть студенты";
        }

        return (
          <Group
            wrap="nowrap"
            gap={0}
            key={group.id}
            className="course-group"
            data-active={filter === group.id}
          >
            <Button
              variant="transparent"
              color="gray"
              size="compact-sm"
              h={34}
              aria-pressed={filter === group.id}
              onClick={() => choose(group.id)}
            >
              {group.name}
            </Button>
            <Rename id={id} group={group} busy={busy} renameGroup={renameGroup} />
            <Tooltip label={reason || "Удалить подгруппу"}>
              <span style={{ display: "flex" }}>
                <ActionIcon
                  color="gray"
                  variant="subtle"
                  aria-label={"Удалить " + group.name}
                  disabled={!!reason || busy}
                  style={{ pointerEvents: reason ? "none" : undefined }}
                  onClick={() => {
                    if (busy) {
                      return;
                    }

                    deleteGroup.mutate(
                      { courseId: id, groupId: group.id },
                      {
                        onSuccess: () => {
                          if (filter === group.id) {
                            choose(null);
                          }

                          notifySuccess("Подгруппа удалена", "top-right");
                        },
                      },
                    );
                  }}
                >
                  <TrashIcon size={15} />
                </ActionIcon>
              </span>
            </Tooltip>
          </Group>
        );
      })}
      <Button
        variant="default"
        leftSection={<PlusIcon size={16} />}
        disabled={busy}
        loading={addGroup.isPending}
        onClick={() => {
          if (busy) {
            return;
          }

          addGroup.mutate(
            { courseId: id },
            { onSuccess: () => notifySuccess("Подгруппа создана", "top-right") },
          );
        }}
      >
        Добавить подгруппу
      </Button>
    </Group>
  );
}

function Rename({
  id,
  group,
  busy,
  renameGroup,
}: {
  id: bigint;
  group: GroupData;
  busy: boolean;
  renameGroup: RenameMutation;
}) {
  const [opened, show] = useState(false);
  const [name, set] = useState(group.name);
  const [error, fail] = useState<string>();

  function save() {
    if (busy) {
      return;
    }

    const parsed = groupName.safeParse(name);

    if (!parsed.success) {
      fail(parsed.error.issues[0].message);

      return;
    }

    renameGroup.mutate(
      { courseId: id, groupId: group.id, name: parsed.data },
      {
        onSuccess: () => {
          show(false);
          notifySuccess("Подгруппа переименована", "top-right");
        },
        onError: (e) => {
          if (e instanceof ORPCError && e.code === "GROUP_EXISTS") {
            fail("Подгруппа с таким названием уже есть");
          }
        },
      },
    );
  }

  return (
    <Popover opened={opened} onChange={show} trapFocus shadow="md" position="bottom">
      <Popover.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          aria-label={"Переименовать " + group.name}
          disabled={busy}
          onClick={() => {
            set(group.name);
            fail(undefined);
            show(!opened);
          }}
        >
          <PencilIcon size={15} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextInput
            data-autofocus
            label="Название подгруппы"
            value={name}
            onChange={(e) => {
              set(e.currentTarget.value);
              fail(undefined);
            }}
            error={error}
          />
          <Button mt="sm" size="xs" type="submit" disabled={busy} loading={renameGroup.isPending}>
            Сохранить
          </Button>
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
