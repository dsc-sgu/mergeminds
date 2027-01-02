import { ActionIcon, Group, Paper, Text } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";

export function PrototypeSwitcher<T extends string>({
  variants,
  current,
  change,
}: {
  variants: Record<T, string>;
  current: T;
  change: (next: T) => void;
}) {
  const keys = Object.keys(variants) as T[];

  function cycle(step: number, keyboard = false) {
    if (
      keyboard &&
      (document.querySelector('[role="dialog"],[role="menu"],[role="listbox"]') ||
        document.activeElement?.closest('[contenteditable], [role="tab"]'))
    ) {
      return;
    }

    const next = keys[(keys.indexOf(current) + step + keys.length) % keys.length];

    if (next) {
      change(next);
    }
  }

  useHotkeys([
    ["ArrowLeft", () => cycle(-1, true), { preventDefault: false }],
    ["ArrowRight", () => cycle(1, true), { preventDefault: false }],
  ]);

  if (!import.meta.env.DEV) {
    return null;
  }

  return (
    <Paper
      shadow="lg"
      bg="dark.8"
      c="white"
      pos="fixed"
      bottom={16}
      left="50%"
      style={{ transform: "translateX(-50%)", zIndex: 95 }}
      radius="xl"
      p={6}
    >
      <Group wrap="nowrap" gap="xs">
        <ActionIcon
          radius="xl"
          color="gray"
          variant="subtle"
          c="white"
          aria-label="Предыдущий вариант"
          onClick={() => cycle(-1)}
        >
          <ArrowLeftIcon />
        </ActionIcon>
        <Text size="sm" fw={600} w={178} ta="center">
          {current} · {variants[current]}
        </Text>
        <ActionIcon
          radius="xl"
          color="gray"
          variant="subtle"
          c="white"
          aria-label="Следующий вариант"
          onClick={() => cycle(1)}
        >
          <ArrowRightIcon />
        </ActionIcon>
      </Group>
    </Paper>
  );
}
