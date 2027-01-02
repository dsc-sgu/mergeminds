// Одноразовый прототип #110. Где разместить управление преподавателями и блокировками рядом с таблицей студентов?
import { useDisclosure } from "@mantine/hooks";
import { useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Menu,
  Modal,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Title,
  Textarea,
  TextInput,
} from "@mantine/core";
import {
  DotsThreeIcon,
  UserPlusIcon,
  UserMinusIcon,
  ProhibitIcon,
  ArrowCounterClockwiseIcon,
  SignOutIcon,
} from "@phosphor-icons/react";
import { PrototypeSwitcher } from "@/ui/prototype-switcher.ui.tsx";
import { MemberIdentity } from "./member-identity.ui.tsx";
import { notifySuccess } from "../shared/notices.ui.ts";

import { VariantA, VariantB, VariantC, type Person } from "./prototype-layouts.ui.tsx";

import { StudentsView } from "./students.ui.tsx";
import { PrototypeActions } from "./prototype-context.ui.ts";
import type { GroupFilterValue } from "./student-selection.ui.ts";
import type { CourseOutputs, ManageableCourse } from "../client.ui.ts";
import { Markdown } from "@/modules/markdown/public.ui.ts";
import { CourseSettings } from "../settings/settings.ui.tsx";
import { PrototypeSettings } from "../settings/mutations.ui.ts";
import { initialCourse, PrototypeNavigation, type Navigation } from "./prototype-navigation.ui.tsx";
import "./prototype.css";

const initialGroups = ["101", "102", "103"].map((name, i) => ({ id: BigInt(i + 1), name }));
const variants = { A: "Вкладки", B: "Боковая панель", C: "Секции" };

type Variant = keyof typeof variants;
const surnames = [
  "Егорова",
  "Кузнецов",
  "Смирнова",
  "Попов",
  "Морозова",
  "Андреев",
  "Петрова",
  "Никитин",
  "Васильева",
  "Фёдоров",
];
const names = [
  ["Ольга Сергеевна", "Дмитрий Викторович"],
  ["Елена Павловна", "Михаил Олегович"],
  ["Ирина Петровна", "Сергей Юрьевич"],
  ["Алёна Игоревна", "Павел Алексеевич"],
  ["Светлана Андреевна", "Александр Иванович"],
];

const extraTeachers = names.flatMap((_, i) =>
  surnames.map((surname, j): Person => ({
    fullName: surname + " " + names[(i + Math.floor(j / 2)) % names.length][j % 2],
    email: "teacher" + (i * surnames.length + j + 1) + "@example.com",
    role: "Преподаватель",
  })),
);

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
  ...extraTeachers.slice(0, 6),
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
  section: requested,
  go,
}: Navigation & {
  variant: Variant;
  change: (v: Variant) => void;
}) {
  const [course, setCourse] =
    useState<Omit<ManageableCourse, "role" | "hasStudents">>(initialCourse);
  const [deleted, setDeleted] = useState(false);

  const [people, setPeople] = useState(initial);
  const [viewer, view] = useState("anna@example.com");
  const me = people.find((p) => p.email === viewer);
  const owner = me?.role === "Владелец";

  const [groups, setGroups] = useState(initialGroups);
  const [groupId, filter] = useState<GroupFilterValue>("all");
  const [revision, reset] = useState(0);

  const [opened, { open, close }] = useDisclosure();
  const [dialog, setDialog] = useState<Action | null>(null);
  const [targets, target] = useState<Person[]>([]);
  const [email, input] = useState("");
  const [searched, lookup] = useState(false);

  const [reason, note] = useState("");
  const [destination, pick] = useState<string | null>(null);
  const [released, release] = useState(false);

  function start(action: Action, rows: Person[] = []) {
    setDialog(action);
    open();
    target(rows);
    input("");
    lookup(false);

    note(rows[0]?.reason ?? "");
    pick(null);
    release(false);
  }

  function clear() {
    setCourse(initialCourse);
    setDeleted(false);
    setGroups(initialGroups);
    filter("all");
    reset((n) => n + 1);
  }

  function apply(action: Action) {
    const patch: Partial<Person> = {
      assign: { role: "Преподаватель", group: undefined },
      demote: { role: "Студент", group: destination ?? undefined },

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

    if (action === "unblock" && dialog === "assign") {
      target(next.filter((p) => p.email === targets[0]?.email));
      release(true);

      return;
    }

    close();
    notifySuccess(
      {
        assign: "Преподаватель назначен",
        demote: "Участник переведён в студенты",

        block: "Участник заблокирован",
        unblock: "Блокировка снята",
        edit: "Причина сохранена",
        leave: "Вы вышли из курса",
        remove: "Участие прекращено",
      }[action],
    );
  }

  const teachers = people.filter((p) => p.role === "Владелец" || p.role === "Преподаватель");
  const [emptyCount, setEmptyCount] = useState(false);
  const minimum = me?.role === "Преподаватель" ? 2 : 1;

  function resizeTeachers(count: number | string) {
    setEmptyCount(count === "");
    if (typeof count !== "number" || count < minimum || count > 50) {
      return;
    }

    if (count < teachers.length) {
      const removed = teachers
        .filter((p) => p.role === "Преподаватель" && p !== me)
        .slice(count - teachers.length);

      setPeople(people.map((p) => (removed.includes(p) ? { ...p, role: "Вне курса" } : p)));

      return;
    }

    const available = [initial[1], ...extraTeachers].filter(
      (candidate) => !people.some((p) => p.email === candidate.email && p.role !== "Вне курса"),
    );
    const additions = available.slice(0, count - teachers.length);
    const restored = people.map(
      (p) => additions.find((candidate) => candidate.email === p.email) ?? p,
    );
    const added = additions.filter((candidate) => !people.some((p) => p.email === candidate.email));

    setPeople([...restored, ...added]);
  }

  const blocked = people.filter((p) => p.role === "Блокировка");
  const LayoutComponent = { A: VariantA, B: VariantB, C: VariantC }[variant];

  function menu(p: Person) {
    if (!owner || p.role !== "Преподаватель") {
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
          <Menu.Item leftSection={<UserPlusIcon />} onClick={() => start("demote", [p])}>
            Перевести в студенты
            <Text size="xs" c="dimmed">
              Потребуется выбрать подгруппу
            </Text>
          </Menu.Item>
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

  const roster: CourseOutputs["roster"] = {
    groups,
    teachers: [],
    students: people.flatMap((p, i) => {
      const group = groups.find((g) => g.name === p.group);

      return p.role === "Студент" && group ? [{ ...p, id: BigInt(i + 1), groupId: group.id }] : [];
    }),
  };

  const table = (
    <PrototypeActions
      value={{
        add: () => {
          const id = groups.reduce((max, g) => (g.id > max ? g.id : max), 0n) + 1n;
          let n = groups.length + 1;

          while (groups.some((g) => g.name === "Подгруппа " + n)) {
            n++;
          }

          setGroups([...groups, { id, name: "Подгруппа " + n }]);
          notifySuccess("Подгруппа создана");
        },
        remove: (id) => setGroups(groups.filter((g) => g.id !== id)),
        rename: (id, name) => {
          if (groups.some((g) => g.name === name && g.id !== id)) {
            return false;
          }

          const previous = groups.find((g) => g.id === id)?.name;

          setGroups(groups.map((g) => (g.id === id ? { id, name } : g)));
          setPeople(people.map((p) => (p.group === previous ? { ...p, group: name } : p)));

          return true;
        },
        promote: owner
          ? (address) =>
              start(
                "assign",
                people.filter((p) => p.email === address),
              )
          : undefined,
        block: (address) =>
          start(
            "block",
            people.filter((p) => p.email === address),
          ),
      }}
    >
      <StudentsView
        courseId={110n}
        roster={roster}
        groupId={groupId}
        onGroupSelect={filter}
        isPending={false}
        isMoving={false}
        onMove={(rows, to, done) => {
          const group = groups.find((g) => g.id === to)?.name;

          setPeople(
            people.map((p) => (rows.some((row) => row.email === p.email) ? { ...p, group } : p)),
          );
          done();
          notifySuccess("Перевод выполнен");
        }}
        onRemove={(rows, done) => {
          setPeople(
            people.map((p) =>
              rows.some((row) => row.email === p.email)
                ? { ...p, role: "Вне курса", group: undefined }
                : p,
            ),
          );
          done();
          notifySuccess("Участие прекращено");
        }}
      />
    </PrototypeActions>
  );

  const staff = (
    <SimpleGrid type="container" cols={{ base: 1, "42em": 2 }} spacing="xl" verticalSpacing="md">
      {teachers.map((p) => (
        <Group
          key={p.email}
          wrap="nowrap"
          gap="xs"
          pb="sm"
          style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}
        >
          <Box flex={1} miw={0}>
            <MemberIdentity person={p} />
          </Box>
          <Text size="xs" c="dimmed">
            {p.role}
          </Text>
          {menu(p)}
        </Group>
      ))}
    </SimpleGrid>
  );
  const blocks = owner ? (
    <Stack>
      {blocked.length === 0 && <Text>Блокировок нет</Text>}
      {blocked.map((p) => (
        <Paper key={p.email} p="md" withBorder>
          <Group justify="space-between">
            <MemberIdentity person={p} />
            <Text size="xs" c="dimmed">
              {p.date}
            </Text>
          </Group>
          <Text my="sm" size="sm" style={{ overflowWrap: "anywhere" }}>
            {p.reason || "Без причины"}
          </Text>
          <Group>
            <Button size="compact-sm" variant="subtle" onClick={() => start("edit", [p])}>
              Изменить причину
            </Button>
            <Button size="compact-sm" variant="default" onClick={() => start("unblock", [p])}>
              Снять блокировку
            </Button>
          </Group>
        </Paper>
      ))}
    </Stack>
  ) : null;

  const person = targets[0];
  const assigning = dialog === "assign" && (!person || searched);
  const action = assigning && person?.date ? "unblock" : dialog;
  const needsGroup = action === "demote";
  const active = !deleted && me && me.role !== "Вне курса" && me.role !== "Блокировка";
  const already = assigning && person && teachers.includes(person);

  const manager = !!active && me.role !== "Студент";
  const invalid =
    (!manager && (requested === "students" || requested === "teachers")) ||
    (!owner && requested === "blocks");
  const section = invalid ? "course" : requested;

  const overview = (
    <Stack>
      <Markdown source={course.description} />
      <Text c="dimmed">Заданий пока нет</Text>
    </Stack>
  );
  const courseSettings = (
    <PrototypeSettings
      value={{
        save: (changes) => {
          const version = course.version + 1;

          setCourse({ ...course, ...changes, version });

          return Promise.resolve({ version });
        },
        remove: () => {
          setDeleted(true);
          go("courses");
          notifySuccess("Курс удалён");
        },
      }}
    >
      <CourseSettings
        key={revision}
        course={{
          ...course,
          role: owner ? "owner" : "teacher",
          hasStudents: roster.students.length > 0,
        }}
      />
    </PrototypeSettings>
  );

  const settings = (
    <Stack>
      {manager && courseSettings}
      {active && !owner && (
        <>
          {manager && <Divider />}
          <Group justify="space-between" gap="md">
            <Stack gap={4}>
              <Title order={3}>Моё участие</Title>
              <Text size="sm" c="dimmed">
                {me.group ? "Вы учитесь в подгруппе " + me.group : "Вы преподаёте на этом курсе"}
              </Text>
            </Stack>
            <Button
              variant="light"
              color="red"
              leftSection={<SignOutIcon />}
              onClick={() => start("leave", [me])}
            >
              Выйти из курса
            </Button>
          </Group>
        </>
      )}
    </Stack>
  );
  const tabs = variant === "A" || !manager;
  const View = tabs ? VariantA : LayoutComponent;

  return (
    <PrototypeNavigation
      section={section}
      name={course.name}
      emoji={course.emoji}
      owner={owner}
      manager={manager}
      active={!!active}
    >
      <Group justify="space-between" gap="xs">
        <Badge color="gray" variant="outline">
          Прототип #110
        </Badge>
        <Group gap="xs">
          <Group gap={6} wrap="nowrap">
            <Text component="label" htmlFor="teacher-count" size="xs" c="dimmed">
              Преподаватели с владельцем
            </Text>
            <NumberInput
              id="teacher-count"
              size="xs"
              w={76}
              min={minimum}
              max={50}
              allowDecimal={false}
              allowNegative={false}
              clampBehavior="strict"
              value={emptyCount ? "" : teachers.length}
              onChange={resizeTeachers}
              onBlur={() => setEmptyCount(false)}
            />
          </Group>
          <Select
            size="xs"
            w={165}
            aria-label="Смотреть как"
            value={viewer}
            allowDeselect={false}
            data={initial.slice(0, 3).map((p) => ({ value: p.email, label: p.role }))}
            onChange={(v) => {
              if (v) {
                if (
                  v === "maria@example.com" &&
                  requested !== "settings" &&
                  requested !== "courses"
                ) {
                  go("course");
                } else if (requested === "blocks" && v !== "anna@example.com") {
                  go("students");
                }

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

      {!active ? (
        <Alert>
          {deleted ? "Курс удалён." : "Вы вышли из курса."} Чтобы продолжить, сбросьте демоданные.
        </Alert>
      ) : (
        section !== "courses" && (
          <>
            {!tabs && section === "course" && overview}
            {!tabs && section === "settings" && settings}
            {(tabs || (section !== "course" && section !== "settings")) && (
              <View
                section={section}
                go={go}
                key={revision}
                overview={overview}
                settings={settings}
                students={manager && table}
                teachers={manager && staff}
                blocks={blocks}
                assign={
                  owner && (
                    <Button
                      variant={variant === "A" ? "default" : "filled"}
                      fullWidth={variant === "A"}
                      leftSection={<UserPlusIcon size={18} />}
                      onClick={() => start("assign")}
                    >
                      Добавить преподавателя
                    </Button>
                  )
                }
              />
            )}
          </>
        )
      )}
      <PrototypeSwitcher
        variants={variants}
        current={variant}
        change={(v) => {
          change(v);
        }}
      />
      <Modal
        centered
        opened={opened}
        onClose={close}
        onExitTransitionEnd={() => setDialog(null)}
        title={
          <Text fw={600}>
            {assigning ? "Добавить преподавателя" : dialog && actions[dialog][0]}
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
                    <Text size="sm">
                      {action === "leave" && person.role === "Студент"
                        ? "Вы потеряете доступ к курсу. Учебные данные сохранятся. Вернуться можно по действующей ссылке."
                        : actions[action][1]}
                    </Text>
                    {needsGroup && (
                      <Select
                        label="Новая подгруппа"
                        placeholder="Выберите подгруппу"
                        required
                        data={groups.map((g) => g.name)}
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
                      <Button variant="default" onClick={close}>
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
    </PrototypeNavigation>
  );
}
