import type { Navigation } from "./prototype-navigation.ui.tsx";
import type { ReactNode } from "react";
import { Accordion, Button, Drawer, Group, Stack, Tabs, Title } from "@mantine/core";
import {
  BookOpenIcon,
  GearSixIcon,
  ChalkboardTeacherIcon,
  UsersIcon,
  ProhibitIcon,
} from "@phosphor-icons/react";

export type Person = {
  fullName: string;
  email: string;
  role: "Владелец" | "Преподаватель" | "Студент" | "Блокировка" | "Вне курса";
  group?: string;
  reason?: string;
  date?: string;
};

type Layout = Navigation & {
  overview: ReactNode;
  settings: ReactNode;
  students: ReactNode;
  teachers: ReactNode;
  blocks: ReactNode;
  assign: ReactNode;
};

export function VariantA({
  overview,
  settings,
  students,
  teachers,
  blocks,
  assign,
  section,
  go,
}: Layout) {
  return (
    <>
      <Tabs
        value={section}
        onChange={(v) => {
          if (
            v === "course" ||
            v === "students" ||
            v === "teachers" ||
            v === "blocks" ||
            v === "settings"
          ) {
            go(v);
          }
        }}
      >
        <Tabs.List>
          <Tabs.Tab value="course" leftSection={<BookOpenIcon size={18} />}>
            О курсе
          </Tabs.Tab>
          {students && (
            <Tabs.Tab value="students" leftSection={<UsersIcon size={18} />}>
              Студенты
            </Tabs.Tab>
          )}
          {teachers && (
            <Tabs.Tab value="teachers" leftSection={<ChalkboardTeacherIcon size={18} />}>
              Преподаватели
            </Tabs.Tab>
          )}
          {blocks && (
            <Tabs.Tab value="blocks" leftSection={<ProhibitIcon size={18} />}>
              Блокировки
            </Tabs.Tab>
          )}
          <Tabs.Tab value="settings" leftSection={<GearSixIcon size={18} />}>
            Настройки
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>
      {section === "course" && overview}
      {section === "settings" && settings}
      {section === "students" && students}
      {section === "teachers" && (
        <Stack>
          {assign}
          {teachers}
        </Stack>
      )}
      {section === "blocks" && blocks}
    </>
  );
}

export function VariantB({ students, teachers, blocks, assign, section, go }: Layout) {
  return (
    <>
      <Group justify="space-between">
        <Title order={3}>Студенты</Title>
        <Group gap="xs">
          <Button variant="default" onClick={() => go("teachers")}>
            Преподаватели
          </Button>
          {blocks && (
            <Button variant="default" onClick={() => go("blocks")}>
              Блокировки
            </Button>
          )}
        </Group>
      </Group>
      {students}
      <Drawer
        position="right"
        size="lg"
        opened={section === "teachers"}
        onClose={() => go("students")}
        title="Преподаватели"
      >
        <Stack>
          {assign}
          {teachers}
        </Stack>
      </Drawer>
      {blocks && (
        <Drawer
          position="right"
          size="lg"
          opened={section === "blocks"}
          onClose={() => go("students")}
          title="Блокировки"
        >
          {blocks}
        </Drawer>
      )}
    </>
  );
}

export function VariantC({ students, teachers, blocks, assign, section, go }: Layout) {
  return (
    <>
      <Group justify="space-between">
        <Title order={3}>Участники</Title>
        {assign}
      </Group>
      <Accordion
        variant="contained"
        value={section === "students" ? null : section}
        onChange={(v) => go(v === "teachers" || v === "blocks" ? v : "students")}
      >
        <Accordion.Item value="teachers">
          <Accordion.Control icon={<ChalkboardTeacherIcon />}>Преподаватели</Accordion.Control>
          <Accordion.Panel>{teachers}</Accordion.Panel>
        </Accordion.Item>
        {blocks && (
          <Accordion.Item value="blocks">
            <Accordion.Control icon={<ProhibitIcon />}>Блокировки</Accordion.Control>
            <Accordion.Panel>{blocks}</Accordion.Panel>
          </Accordion.Item>
        )}
      </Accordion>
      <Title order={4}>Студенты</Title>
      {students}
    </>
  );
}
