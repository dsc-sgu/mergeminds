import { useState, type ReactNode } from "react";
import { Accordion, Button, Drawer, Group, Stack, Tabs, Title } from "@mantine/core";
import { ChalkboardTeacherIcon, UsersIcon, ProhibitIcon } from "@phosphor-icons/react";

export type Person = {
  fullName: string;
  email: string;
  role: "Владелец" | "Преподаватель" | "Студент" | "Блокировка" | "Вне курса";
  group?: string;
  reason?: string;
  date?: string;
};

type Layout = { students: ReactNode; teachers: ReactNode; blocks: ReactNode; assign: ReactNode };

export function VariantA({ students, teachers, blocks, assign }: Layout) {
  const [section, set] = useState<string | null>("students");

  return (
    <>
      <Tabs value={section} onChange={set}>
        <Tabs.List>
          <Tabs.Tab value="students" leftSection={<UsersIcon size={17} />}>
            Студенты
          </Tabs.Tab>
          <Tabs.Tab value="teachers" leftSection={<ChalkboardTeacherIcon size={17} />}>
            Преподаватели
          </Tabs.Tab>
          {blocks && (
            <Tabs.Tab value="blocks" leftSection={<ProhibitIcon size={17} />}>
              Блокировки
            </Tabs.Tab>
          )}
        </Tabs.List>
      </Tabs>
      {section === "students" && students}
      {section === "teachers" && (
        <Stack>
          <Group justify="space-between">
            <Title order={3}>Преподаватели</Title>
            {assign}
          </Group>
          {teachers}
        </Stack>
      )}
      {section === "blocks" && blocks}
    </>
  );
}

export function VariantB({ students, teachers, blocks, assign }: Layout) {
  const [panel, set] = useState<string | null>(null);

  return (
    <>
      <Group justify="space-between">
        <Title order={3}>Студенты</Title>
        <Group gap="xs">
          <Button variant="default" onClick={() => set("Преподаватели")}>
            Преподаватели
          </Button>
          {blocks && (
            <Button variant="default" onClick={() => set("Блокировки")}>
              Блокировки
            </Button>
          )}
        </Group>
      </Group>
      {students}
      <Drawer position="right" size="lg" opened={!!panel} onClose={() => set(null)} title={panel}>
        {panel === "Преподаватели" ? (
          <Stack>
            {assign}
            {teachers}
          </Stack>
        ) : (
          blocks
        )}
      </Drawer>
    </>
  );
}

export function VariantC({ students, teachers, blocks, assign }: Layout) {
  return (
    <>
      <Group justify="space-between">
        <Title order={3}>Участники</Title>
        {assign}
      </Group>
      <Accordion variant="contained" multiple>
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
