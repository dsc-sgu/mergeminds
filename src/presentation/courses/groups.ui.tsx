import { useDisclosure } from "@mantine/hooks";
import { schemaResolver, useForm } from "@mantine/form";
import { ORPCError } from "@orpc/client";
import { ActionIcon, Button, Group, Popover, TextInput, Tooltip } from "@mantine/core";
import { PencilIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { renameGroupInput } from "./schemas.shared.ts";
import type { CourseOutputs } from "./client.ui.ts";
import { useGroupMutations } from "./roster-mutations.ui.ts";
import { notifySuccess } from "./notices.ui.ts";

type CourseRoster = CourseOutputs["roster"];
type GroupData = CourseRoster["groups"][number];
type RenameMutation = ReturnType<typeof useGroupMutations>["renameGroup"];
type Props = {
  id: bigint;
  roster: CourseRoster;
  activeGroupId: bigint | null;
  onGroupSelect: (value: bigint | null) => void;
};
export function Groups({ id, roster, activeGroupId, onGroupSelect }: Props) {
  const { addGroup, renameGroup, deleteGroup } = useGroupMutations();
  const isPending = addGroup.isPending || renameGroup.isPending || deleteGroup.isPending;

  return (
    <Group gap="xs">
      <Group gap={0} className="course-group" data-active={!activeGroupId}>
        <Button
          variant="transparent"
          color="gray"
          size="compact-sm"
          h={34}
          aria-pressed={!activeGroupId}
          onClick={() => onGroupSelect(null)}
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
            data-active={activeGroupId === group.id}
          >
            <Button
              variant="transparent"
              color="gray"
              size="compact-sm"
              h={34}
              aria-pressed={activeGroupId === group.id}
              onClick={() => onGroupSelect(group.id)}
            >
              {group.name}
            </Button>
            <Rename id={id} group={group} isPending={isPending} renameGroup={renameGroup} />
            <Tooltip label={reason || "Удалить подгруппу"}>
              <span style={{ display: "flex" }}>
                <ActionIcon
                  color="gray"
                  variant="subtle"
                  aria-label={"Удалить " + group.name}
                  disabled={!!reason || isPending}
                  style={{ pointerEvents: reason ? "none" : undefined }}
                  onClick={() => {
                    if (isPending) {
                      return;
                    }

                    deleteGroup.mutate(
                      { courseId: id, groupId: group.id },
                      {
                        onSuccess: () => {
                          if (activeGroupId === group.id) {
                            onGroupSelect(null);
                          }

                          notifySuccess("Подгруппа удалена");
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
        disabled={isPending}
        loading={addGroup.isPending}
        onClick={() => {
          if (isPending) {
            return;
          }

          addGroup.mutate(
            { courseId: id },
            { onSuccess: () => notifySuccess("Подгруппа создана") },
          );
        }}
      >
        Добавить подгруппу
      </Button>
    </Group>
  );
}

const renameFields = renameGroupInput.pick({ name: true });

function Rename({
  id,
  group,
  isPending,
  renameGroup,
}: {
  id: bigint;
  group: GroupData;
  isPending: boolean;
  renameGroup: RenameMutation;
}) {
  const form = useForm({
    mode: "uncontrolled",
    initialValues: { name: group.name },
    validate: schemaResolver(renameFields, { sync: true }),
    transformValues: (values) => renameFields.parse(values),
  });
  const [opened, { toggle, close, set: setOpened }] = useDisclosure(false, {
    onOpen: () => {
      form.setInitialValues({ name: group.name });
      form.reset();
    },
  });

  const save = form.onSubmit(({ name }) => {
    if (isPending) {
      return;
    }

    renameGroup.mutate(
      { courseId: id, groupId: group.id, name },
      {
        onSuccess: () => {
          close();
          notifySuccess("Подгруппа переименована");
        },
        onError: (e) => {
          if (e instanceof ORPCError && e.code === "GROUP_EXISTS") {
            form.setFieldError("name", "Подгруппа с таким названием уже есть");
          }
        },
      },
    );
  });

  return (
    <Popover opened={opened} onChange={setOpened} trapFocus shadow="md" position="bottom">
      <Popover.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          aria-label={"Переименовать " + group.name}
          disabled={isPending}
          onClick={toggle}
        >
          <PencilIcon size={15} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <form onSubmit={save}>
          <TextInput
            data-autofocus
            label="Название подгруппы"
            key={form.key("name")}
            {...form.getInputProps("name")}
          />
          <Button
            mt="sm"
            size="xs"
            type="submit"
            disabled={isPending}
            loading={renameGroup.isPending}
          >
            Сохранить
          </Button>
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
