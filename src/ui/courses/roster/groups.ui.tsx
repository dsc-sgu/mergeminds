import { useContext } from "react";
import { PrototypeActions } from "./prototype-context.ui.ts";
import { useDisclosure } from "@mantine/hooks";
import { schemaResolver, useForm } from "@mantine/form";
import { ActionIcon, Button, Group, Popover, TextInput, Tooltip } from "@mantine/core";
import { PencilIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { renameGroupInput } from "@/api/courses/schemas.shared.ts";
import type { GroupFilterValue } from "./student-selection.ui.ts";
import type { CourseOutputs } from "../client.ui.ts";
import {
  useAddGroup,
  useDeleteGroup,
  useIsGroupMutating,
  useRenameGroup,
} from "./roster-mutations.ui.ts";
import { notifySuccess } from "../shared/notices.ui.ts";

type CourseRoster = CourseOutputs["roster"];
type GroupData = CourseRoster["groups"][number];
type Props = {
  courseId: bigint;
  roster: CourseRoster;
  activeGroupId: GroupFilterValue;
  onGroupSelect: (value: GroupFilterValue) => void;
};

function whyCannotDelete(roster: CourseRoster, groupId: bigint) {
  if (roster.groups.length === 1) {
    return "Нельзя удалить последнюю подгруппу";
  }

  if (roster.students.some((student) => student.groupId === groupId)) {
    return "В подгруппе есть студенты";
  }

  return null;
}

export function Groups({ courseId, roster, activeGroupId, onGroupSelect }: Props) {
  const addGroup = useAddGroup(courseId);
  const deleteGroup = useDeleteGroup(courseId);
  const demo = useContext(PrototypeActions);
  const isPending = useIsGroupMutating(courseId);

  return (
    <Group gap="xs">
      <Group gap={0} className="course-group" data-active={activeGroupId === "all"}>
        <Button
          variant="transparent"
          color="gray"
          size="compact-sm"
          h={34}
          aria-pressed={activeGroupId === "all"}
          onClick={() => onGroupSelect("all")}
        >
          Все подгруппы
        </Button>
      </Group>
      {roster.groups.map((group) => {
        const reason = whyCannotDelete(roster, group.id);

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
            <Rename courseId={courseId} group={group} />
            <Tooltip label={reason ?? "Удалить подгруппу"}>
              <span style={{ display: "flex" }}>
                <ActionIcon
                  color="gray"
                  variant="subtle"
                  className="course-group-delete"
                  aria-label={"Удалить " + group.name}
                  disabled={!!reason || isPending}
                  style={{ pointerEvents: reason ? "none" : undefined }}
                  onClick={() => {
                    const onSuccess = () => {
                      if (activeGroupId === group.id) {
                        onGroupSelect("all");
                      }

                      notifySuccess("Подгруппа удалена");
                    };

                    if (demo) {
                      demo.remove(group.id);
                      onSuccess();

                      return;
                    }

                    deleteGroup.mutate(group.id, { onSuccess });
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
        onClick={() =>
          demo
            ? demo.add()
            : addGroup.mutate(undefined, { onSuccess: () => notifySuccess("Подгруппа создана") })
        }
      >
        Добавить подгруппу
      </Button>
    </Group>
  );
}

const renameFields = renameGroupInput.pick({ name: true });

function Rename({ courseId, group }: { courseId: bigint; group: GroupData }) {
  const demo = useContext(PrototypeActions);
  const isPending = useIsGroupMutating(courseId);
  const form = useForm({
    mode: "uncontrolled",
    initialValues: { name: group.name },
    validate: schemaResolver(renameFields, { sync: true }),
  });
  const renameGroup = useRenameGroup(courseId, group.id, () => {
    form.setFieldError("name", "Подгруппа с таким названием уже есть");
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

    if (demo) {
      if (!demo.rename(group.id, name)) {
        form.setFieldError("name", "Подгруппа с таким названием уже есть");

        return;
      }

      close();
      notifySuccess("Подгруппа переименована");

      return;
    }

    renameGroup.mutate(name, {
      onSuccess: () => {
        close();
        notifySuccess("Подгруппа переименована");
      },
    });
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
