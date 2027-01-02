// Одноразовый прототип #110. Где проще управлять составом — во вкладках, в общем списке или по подгруппам?
import { useState } from "react";
import {
  ActionIcon,
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Checkbox,
  Divider,
  Group,
  Menu,
  Modal,
  Paper,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import {
  DotsThreeIcon,
  MagnifyingGlassIcon,
  UserPlusIcon,
  UserMinusIcon,
  ProhibitIcon,
  ArrowsLeftRightIcon,
  ArrowCounterClockwiseIcon,
  SignOutIcon,
} from "@phosphor-icons/react";
import { PrototypeSwitcher } from "@/ui/prototype-switcher.ui.tsx";
import { MemberIdentity } from "./member-identity.ui.tsx";
import { notifySuccess } from "../shared/notices.ui.ts";

import { VariantA, VariantB, VariantC, type Person, groups } from "./prototype-layouts.ui.tsx";

const variants = { A: "Вкладки", B: "Общий список", C: "По подгруппам" };

type Variant = keyof typeof variants;
const initial: Person[] = [
  { fullName: "Волкова Анна Игоревна", email: "anna@example.com", role: "Владелец" },
  { fullName: "Орлов Илья Павлович", email: "ilya@example.com", role: "Преподаватель" },
  { fullName: "Белова Мария Олеговна", email: "maria@example.com", role: "Студент", group: "101" },
  { fullName: "Громов Максим Юрьевич", email: "max@example.com", role: "Студент", group: "102" },
  { fullName: "Зайцева Софья Ивановна", email: "sonya@example.com", role: "Студент", group: "101" },
  { fullName: "Исаев Артём Петрович", email: "artem@example.com", role: "Студент", group: "103" },
  { fullName: "Ким Алиса Андреевна", email: "alisa@example.com", role: "Студент", group: "102" },
  { fullName: "Лебедев Павел Юрьевич", email: "pavel@example.com", role: "Студент", group: "103" },
  { fullName: "Мишина Вера Игоревна", email: "vera@example.com", role: "Студент", group: "101" },
  {
    fullName: "Соколов Иван Ильич",
    email: "ivan@example.com",
    role: "Блокировка",
    date: "12.12.2026",
    reason: "Рассылка спама в обсуждениях курса",
  },
  { fullName: "Фомина Дарья Павловна", email: "daria@example.com", role: "Вне курса" },
];
const actions = {
  assign: [
    "Назначить преподавателем",
    "Пользователь сможет управлять студентами курса. Если он учится на курсе, то покинет подгруппу. Учебные данные сохранятся.",
  ],
  demote: [
    "Перевести в студенты",
    "Права преподавателя будут сняты. Участник продолжит обучение в выбранной подгруппе. Учебные данные сохранятся.",
  ],
  move: ["Сменить подгруппу", "Учебные данные сохранятся."],
  remove: [
    "Исключить из курса",
    "Участие прекратится. Вернуться можно по действующей ссылке только студентом. Учебные данные сохранятся.",
  ],
  block: [
    "Заблокировать",
    "Участие прекратится. До снятия блокировки нельзя вступить по ссылке или стать преподавателем. Учебные данные сохранятся.",
  ],
  unblock: [
    "Снять блокировку",
    "Снова можно будет вступить по действующей ссылке или получить назначение преподавателем. Участие автоматически не восстановится.",
  ],
  edit: ["Изменить причину", "Изменение причины не снимает блокировку."],
  leave: [
    "Выйти из курса",
    "Вы потеряете доступ к курсу. Вернуться по ссылке можно только студентом. Восстановить права преподавателя сможет владелец. Учебные данные сохранятся.",
  ],
} as const;

type Action = keyof typeof actions;
export function RosterPrototype({
  variant,
  change,
  title,
}: {
  variant: Variant;
  change: (v: Variant) => void;
  title: string;
}) {
  const [people, setPeople] = useState(initial);
  const [viewer, view] = useState("anna@example.com");
  const me = people.find((p) => p.email === viewer);
  const owner = me?.role === "Владелец";

  const [query, search] = useState("");
  const [group, filter] = useState<string | null>(null);
  const [selected, select] = useState<Person[]>([]);

  const [dialog, open] = useState<Action | null>(null);
  const [targets, target] = useState<Person[]>([]);
  const [email, input] = useState("");
  const [searched, lookup] = useState(false);

  const [reason, note] = useState("");
  const [destination, pick] = useState<string | null>(null);
  const [released, release] = useState(false);

  function start(action: Action, rows: Person[] = []) {
    open(action);
    target(rows);
    input("");
    lookup(false);

    note(rows[0]?.reason ?? "");
    pick(null);
    release(false);
  }

  function clear() {
    search("");
    filter(null);
    select([]);
  }

  function apply(action: Action) {
    const patch: Partial<Person> = {
      assign: { role: "Преподаватель", group: undefined },
      demote: { role: "Студент", group: destination ?? undefined },
      move: { group: destination ?? undefined },
      block: {
        role: "Блокировка",
        date: new Date().toLocaleDateString("ru-RU"),
        group: undefined,
        reason,
      },
      unblock: { role: "Вне курса", reason: undefined, date: undefined },
      edit: { reason },
      leave: { role: "Вне курса", group: undefined },
      remove: { role: "Вне курса", group: undefined },
    }[action] as Partial<Person>;
    const next = people.map((p) => (targets.includes(p) ? { ...p, ...patch } : p));

    setPeople(next);
    select([]);
    if (action === "unblock" && dialog === "assign") {
      target(next.filter((p) => p.email === targets[0]?.email));
      release(true);

      return;
    }

    open(null);
    notifySuccess(
      {
        assign: "Преподаватель назначен",
        demote: "Участник переведён в студенты",
        move: "Подгруппа изменена",
        block: "Участник заблокирован",
        unblock: "Блокировка снята",
        edit: "Причина сохранена",
        leave: "Вы вышли из курса",
        remove: "Участие прекращено",
      }[action],
    );
  }

  const students = people.filter((p) => p.role === "Студент");
  const teachers = people.filter((p) => p.role === "Владелец" || p.role === "Преподаватель");
  const blocked = people.filter((p) => p.role === "Блокировка");
  const panels = [
    { label: "Студенты", rows: students },
    { label: "Преподаватели", rows: teachers },
    ...(owner ? [{ label: "Блокировки", rows: blocked }] : []),
  ];
  const LayoutComponent = { A: VariantA, B: VariantB, C: VariantC }[variant];

  function menu(p: Person) {
    const student = p.role === "Студент";

    if (!student && !(owner && p.role === "Преподаватель")) {
      return null;
    }

    return (
      <Menu position="bottom-end" width={282}>
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" aria-label={"Действия · " + p.fullName}>
            <DotsThreeIcon size={23} weight="bold" />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          {owner && (
            <Menu.Item
              leftSection={<UserPlusIcon />}
              onClick={() => start(student ? "assign" : "demote", [p])}
            >
              {student ? "Назначить преподавателем" : "Перевести в студенты"}
              <Text size="xs" c="dimmed">
                {student
                  ? "Покинет подгруппу и получит права преподавателя"
                  : "Потребуется выбрать подгруппу"}
              </Text>
            </Menu.Item>
          )}
          {student && (
            <Menu.Item leftSection={<ArrowsLeftRightIcon />} onClick={() => start("move", [p])}>
              Сменить подгруппу
            </Menu.Item>
          )}
          <Menu.Divider />
          <Menu.Item
            leftSection={<UserMinusIcon />}
            color="red"
            onClick={() => start("remove", [p])}
          >
            Исключить из курса
            <Text c="dimmed" size="xs">
              Сможет вернуться по ссылке
            </Text>
          </Menu.Item>
          <Menu.Item leftSection={<ProhibitIcon />} color="red" onClick={() => start("block", [p])}>
            Заблокировать
            <Text c="dimmed" size="xs">
              Не сможет вернуться до разблокировки
            </Text>
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    );
  }

  function render(rows: Person[]) {
    const visible = rows.filter(
      (p) =>
        (!group || p.group === group) &&
        (p.fullName + " " + p.email).toLowerCase().includes(query.toLowerCase().trim()),
    );
    const selectable = visible.filter((p) => p.role === "Студент");

    return (
      <Stack gap="sm">
        <Group gap="xs">
          <TextInput
            flex={1}
            miw={165}
            placeholder="Поиск по ФИО или email"
            leftSection={<MagnifyingGlassIcon />}
            value={query}
            onChange={(e) => {
              search(e.currentTarget.value);
              select([]);
            }}
          />
          {rows.some((p) => p.group) && variant !== "C" && (
            <Select
              w={165}
              placeholder="Все подгруппы"
              data={groups}
              clearable
              value={group}
              onChange={(v) => {
                filter(v);
                select([]);
              }}
            />
          )}
        </Group>
        {rows === blocked && (
          <Text size="sm" c="dimmed">
            Блокировка действует бессрочно. Причины видите только вы.
          </Text>
        )}
        {selectable.length > 0 && (
          <Group>
            <Checkbox
              size="sm"
              label={"Все студенты · " + selectable.length}
              checked={selected.length === selectable.length}
              indeterminate={selected.length > 0 && selected.length < selectable.length}
              onChange={(e) => select(e.currentTarget.checked ? selectable : [])}
            />
            {selected.length > 0 && (
              <>
                <Button size="compact-sm" variant="light" onClick={() => start("move", selected)}>
                  Перевести ({selected.length})
                </Button>
                <Button
                  size="compact-sm"
                  color="red"
                  variant="light"
                  onClick={() => start("remove", selected)}
                >
                  Исключить ({selected.length})
                </Button>
              </>
            )}
          </Group>
        )}
        {!visible.length && <Text c="dimmed">Список пуст</Text>}
        <Stack gap={0}>
          {visible.map((p) => (
            <Box
              key={p.email}
              py="sm"
              style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}
            >
              <Group wrap="nowrap" gap="xs">
                {p.role === "Студент" && (
                  <Checkbox
                    aria-label={p.fullName}
                    checked={selected.includes(p)}
                    onChange={(e) =>
                      select(
                        e.currentTarget.checked
                          ? [...selected, p]
                          : selected.filter((x) => x !== p),
                      )
                    }
                  />
                )}
                <Avatar size="sm" name={p.fullName} color="initials" visibleFrom="sm" />
                <Box flex={1} miw={0}>
                  <MemberIdentity person={p} />
                </Box>
                <Badge variant="light" color={p.group ? "gray" : "blue"} tt="none">
                  {p.group ?? p.date ?? p.role}
                </Badge>
                {menu(p)}
              </Group>
              {p.date && (
                <Stack gap={5} mt="xs">
                  <Text size="sm" style={{ overflowWrap: "anywhere" }}>
                    {p.reason || "Без причины"}
                  </Text>
                  <Group>
                    <Button size="compact-sm" variant="subtle" onClick={() => start("edit", [p])}>
                      Изменить причину
                    </Button>
                    <Button
                      size="compact-sm"
                      variant="default"
                      onClick={() => start("unblock", [p])}
                    >
                      Снять блокировку
                    </Button>
                  </Group>
                </Stack>
              )}
            </Box>
          ))}
        </Stack>
      </Stack>
    );
  }

  const person = targets[0];
  const assigning = dialog === "assign";
  const action = assigning && person?.date ? "unblock" : dialog;
  const needsGroup = action === "move" || action === "demote";
  const active = me && me.role !== "Вне курса" && me.role !== "Блокировка";
  const already = assigning && person && teachers.includes(person);

  return (
    <Stack className="course-page" pb={90} gap="lg">
      <Group justify="space-between" gap="xs">
        <Badge color="gray" variant="outline">
          Прототип #110
        </Badge>
        <Group gap="xs">
          <Select
            size="xs"
            w={165}
            aria-label="Смотреть как"
            value={viewer}
            allowDeselect={false}
            data={initial.slice(0, 3).map((p) => ({ value: p.email, label: p.role }))}
            onChange={(v) => {
              if (v) {
                view(v);
                setPeople(initial);
                clear();
              }
            }}
          />
          <ActionIcon
            title="Сбросить демоданные"
            variant="default"
            onClick={() => {
              setPeople(initial);
              clear();
            }}
          >
            <ArrowCounterClockwiseIcon />
          </ActionIcon>
        </Group>
      </Group>
      <Title order={2}>{title}</Title>
      {!active ? (
        <Alert>Вы вышли из курса. Чтобы продолжить, сбросьте демоданные.</Alert>
      ) : (
        <>
          <Group justify="space-between">
            <Title order={3}>{me.role === "Студент" ? "Моё участие" : "Участники"}</Title>
            {owner ? (
              <Button leftSection={<UserPlusIcon size={18} />} onClick={() => start("assign")}>
                Назначить преподавателя
              </Button>
            ) : (
              <Button
                variant="default"
                leftSection={<SignOutIcon />}
                onClick={() => start("leave", [me])}
              >
                Выйти из курса
              </Button>
            )}
          </Group>
          {me.role === "Студент" ? (
            <Paper p="md" withBorder>
              <MemberIdentity person={me} />
              <Text mt="sm">Подгруппа {me.group}</Text>
            </Paper>
          ) : (
            <LayoutComponent key={viewer} panels={panels} render={render} clear={clear} />
          )}
        </>
      )}
      <Text size="xs" c="dimmed">
        Демоданные сбрасываются при смене роли или перезагрузке страницы.
      </Text>
      <PrototypeSwitcher
        variants={variants}
        current={variant}
        change={(v) => {
          clear();
          change(v);
        }}
      />
      <Modal
        centered
        opened={!!dialog}
        onClose={() => open(null)}
        title={
          <Text fw={600}>
            {assigning ? "Назначить преподавателя" : dialog && actions[dialog][0]}
          </Text>
        }
      >
        <Stack>
          {assigning && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                target(people.filter((p) => p.email === email.trim().toLowerCase()));
                lookup(true);
                release(false);
              }}
            >
              <Group align="end" gap="xs">
                <TextInput
                  flex={1}
                  miw={0}
                  label="Email"
                  type="email"
                  required
                  value={email}
                  placeholder="name@example.com"
                  onChange={(e) => {
                    input(e.currentTarget.value);
                    lookup(false);
                    target([]);
                    release(false);
                  }}
                />
                <Button type="submit" variant="light">
                  Найти
                </Button>
              </Group>
              {!person && (
                <>
                  <Text size="xs" c="dimmed" mt="xs">
                    Демо · подставить email
                  </Text>
                  <Group gap={6} mt={4}>
                    {["daria", "maria", "ivan", "ilya", "anna", "unknown"].map((name) => (
                      <Button
                        key={name}
                        size="compact-xs"
                        variant="default"
                        onClick={() => {
                          input(name + "@example.com");
                          lookup(false);
                        }}
                      >
                        {people.find((p) => p.email === name + "@example.com")?.role ??
                          "Нет аккаунта"}
                      </Button>
                    ))}
                  </Group>
                </>
              )}
            </form>
          )}
          {searched && !person && (
            <Alert color="yellow">
              Пользователь не найден. Аккаунт не создан, письмо не отправлено.
            </Alert>
          )}
          {person && (
            <>
              <Paper withBorder p="sm">
                <Stack gap="sm">
                  {targets.map((p) => (
                    <Group key={p.email} gap="xs">
                      <MemberIdentity person={p} />
                      <Badge variant="light" tt="none">
                        {p.group ? "Подгруппа " + p.group : p.role}
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              </Paper>
              {released && (
                <Alert color="green">Блокировка снята. Участие пока не восстановлено.</Alert>
              )}
              {already ? (
                <Text>
                  {person.role === "Владелец"
                    ? "Роль владельца изменить нельзя."
                    : "Уже преподаёт на этом курсе."}
                </Text>
              ) : (
                action && (
                  <>
                    {action === "unblock" && (
                      <Alert color="orange" title={"Блокировка от " + person.date}>
                        <Text size="sm" style={{ overflowWrap: "anywhere" }}>
                          {person.reason || "Причина не указана"}
                        </Text>
                      </Alert>
                    )}
                    <Text size="sm">{actions[action][1]}</Text>
                    {needsGroup && (
                      <Select
                        label="Новая подгруппа"
                        placeholder="Выберите подгруппу"
                        required
                        data={groups.filter((g) => !targets.every((p) => p.group === g))}
                        value={destination}
                        onChange={pick}
                      />
                    )}
                    {(action === "edit" || action === "block") && (
                      <Textarea
                        label="Причина блокировки"
                        description="Необязательно. Видна только владельцу курса."
                        value={reason}
                        onChange={(e) => note(e.currentTarget.value)}
                      />
                    )}
                    <Divider />
                    <Group justify="end" gap="xs">
                      <Button variant="default" onClick={() => open(null)}>
                        {released ? "Закрыть" : "Отмена"}
                      </Button>
                      <Button
                        disabled={needsGroup && !destination}
                        color={["remove", "block", "leave"].includes(action) ? "red" : "blue"}
                        onClick={() => apply(action)}
                      >
                        {action === "edit" ? "Сохранить" : actions[action][0]}
                      </Button>
                    </Group>
                  </>
                )
              )}
            </>
          )}
        </Stack>
      </Modal>
    </Stack>
  );
}
