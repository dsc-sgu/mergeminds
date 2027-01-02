import { useState, type ReactNode } from "react";
import { Tabs, Badge, Button, Group, Stack, NavLink, Grid, Box, Title } from "@mantine/core";

export type Person = {
  fullName: string;
  email: string;
  role: "Владелец" | "Преподаватель" | "Студент" | "Блокировка" | "Вне курса";
  group?: string;
  reason?: string;
  date?: string;
};
export const groups = ["101", "102", "103"];

type Panel = { label: string; rows: Person[] };
type Layout = { clear: () => void; panels: Panel[]; render: (rows: Person[]) => ReactNode };

export function VariantA({ panels, render, clear }: Layout) {
  const [tab, set] = useState<string | null>("Студенты");

  return (
    <Tabs
      value={tab}
      onChange={(v) => {
        clear();
        set(v);
      }}
    >
      <Tabs.List>
        {panels.map((p) => (
          <Tabs.Tab
            key={p.label}
            value={p.label}
            rightSection={
              <Badge size="sm" variant="light">
                {p.rows.length}
              </Badge>
            }
          >
            {p.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {panels.map((p) => (
        <Tabs.Panel key={p.label} value={p.label} pt="md">
          {tab === p.label && render(p.rows)}
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}

export function VariantB({ panels, render, clear }: Layout) {
  const [view, set] = useState("Все участники");
  const active = panels.filter((p) => p.label !== "Блокировки").flatMap((p) => p.rows);
  const options = [{ label: "Все участники", rows: active }, ...panels];

  return (
    <Stack>
      <Group gap="xs">
        {options.map((p) => (
          <Button
            key={p.label}
            size="xs"
            radius="xl"
            variant={view === p.label ? "filled" : "default"}
            onClick={() => {
              clear();
              set(p.label);
            }}
          >
            {p.label} · {p.rows.length}
          </Button>
        ))}
      </Group>
      {render(options.find((p) => p.label === view)?.rows ?? active)}
    </Stack>
  );
}

export function VariantC({ panels, render, clear }: Layout) {
  const students = panels.find((p) => p.label === "Студенты");
  const sections = [
    ...groups.map((g) => ({
      label: "Подгруппа " + g,
      rows: students?.rows.filter((p) => p.group === g) ?? [],
    })),
    ...panels.filter((p) => p !== students),
  ];
  const [index, set] = useState(0);
  const panel = sections[index] ?? sections[0];

  return (
    <Grid>
      <Grid.Col span={{ base: 12, sm: 4 }}>
        <Box>
          {sections.map((p, i) => (
            <NavLink
              key={p.label}
              active={i === index}
              label={p.label}
              rightSection={p.rows.length}
              onClick={() => {
                clear();
                set(i);
              }}
            />
          ))}
        </Box>
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 8 }}>
        <Stack miw={0}>
          <Title order={4}>{panel?.label}</Title>
          {render(panel?.rows ?? [])}
        </Stack>
      </Grid.Col>
    </Grid>
  );
}
