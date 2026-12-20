import { useLayoutEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Popover,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  CaretDownIcon,
  SmileyIcon,
  TextBIcon,
  TextItalicIcon,
  TextHIcon,
  ListBulletsIcon,
  ListNumbersIcon,
} from "@phosphor-icons/react";
import { settings, type Settings } from "../../domain/courses/course.shared.ts";
import { lengthOf } from "../../domain/text.shared.ts";
import { Markdown } from "./markdown.ui.tsx";

const emojiKeywords = {
  "📚": "книга книги book books",
  "💻": "компьютер laptop computer",
  "🧪": "пробирка химия test chemistry",
  "🧮": "счёты математика math abacus",
  "🎓": "выпуск graduation",
  "📝": "заметка memo write",
  "💡": "идея лампа idea bulb",
  "🎯": "цель target",
  "🚀": "ракета rocket",
  "🛠️": "инструменты tools",
  "✅": "галочка check",
  "🔥": "огонь fire",
  "🐍": "змея python snake",
  "🌍": "земля earth",
  "🔬": "микроскоп microscope",
  "🎨": "искусство art",
} satisfies Record<Settings["emoji"], string>;

export function EmojiPicker({
  value,
  select,
}: {
  value?: string;
  select: (symbol: Settings["emoji"]) => void;
}) {
  const [opened, set] = useState(false);
  const [query, search] = useState("");
  const toggle = () => {
    search("");
    set(!opened);
  };

  return (
    <Popover
      opened={opened}
      onChange={set}
      position="bottom-start"
      shadow="md"
      trapFocus
      width={260}
    >
      <Popover.Target>
        {value ? (
          <Button
            variant="default"
            aria-label="Выбрать эмодзи"
            onClick={toggle}
            rightSection={<CaretDownIcon size={14} />}
          >
            {value}
          </Button>
        ) : (
          <ActionIcon
            variant="subtle"
            color="gray"
            title="Вставить эмодзи"
            aria-label="Вставить эмодзи"
            onClick={toggle}
          >
            <SmileyIcon size={19} />
          </ActionIcon>
        )}
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <TextInput
            data-autofocus
            aria-label="Поиск эмодзи"
            placeholder="Поиск эмодзи"
            value={query}
            onChange={(e) => search(e.currentTarget.value)}
          />
          <SimpleGrid cols={6} spacing={4}>
            {settings.shape.emoji.options
              .filter((icon) =>
                (icon + " " + emojiKeywords[icon]).includes(query.toLowerCase().trim()),
              )
              .map((icon) => (
                <ActionIcon
                  variant="subtle"
                  key={icon}
                  aria-label={"Эмодзи " + icon}
                  onClick={() => {
                    set(false);
                    select(icon);
                  }}
                >
                  {icon}
                </ActionIcon>
              ))}
          </SimpleGrid>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

const formats = [
  ["Жирный", TextBIcon, "**"],
  ["Курсив", TextItalicIcon, "*"],
  ["Заголовок", TextHIcon, "## "],
  ["Маркированный список", ListBulletsIcon, "- "],
  ["Нумерованный список", ListNumbersIcon, "1. "],
] as const;

type Snapshot = { value: string; start: number; end: number };
function snapshot(field: HTMLTextAreaElement): Snapshot {
  return { value: field.value, start: field.selectionStart, end: field.selectionEnd };
}

export function Editor({
  value,
  change,
  error,
}: {
  value: string;
  change: (value: string) => void;
  error?: string;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const undo = useRef<Snapshot[]>([]);
  const redo = useRef<Snapshot[]>([]);
  const before = useRef<Snapshot | null>(null);
  const [tab, setTab] = useState<string | null>("edit");

  function commit(previous: Snapshot, text: string) {
    undo.current.push(previous);
    redo.current = [];
    change(text);
  }

  const cursor = useRef<Snapshot | null>(null);

  useLayoutEffect(() => {
    const next = cursor.current;

    if (next) {
      cursor.current = null;
      field.current?.focus();
      field.current?.setSelectionRange(next.start, next.end);
    }
  });
  function restore(next: Snapshot) {
    cursor.current = next;
    change(next.value);
  }

  function insert(marker: string, emoji = false) {
    if (!field.current) {
      return;
    }

    const previous = snapshot(field.current);
    const inline = marker === "*" || marker === "**";
    const end = previous.end;
    const start =
      inline || emoji ? previous.start : value.slice(0, previous.start).lastIndexOf("\n") + 1;
    const selected = value.slice(start, end);

    let replacement = selected
      .split("\n")
      .map((line, i) => (marker === "1. " ? `${i + 1}. ` : marker) + line)
      .join("\n");

    if (inline) {
      replacement = marker + selected + marker;
    }

    if (emoji) {
      replacement = marker;
    }

    const text = value.slice(0, start) + replacement + value.slice(end);
    const caret = start + replacement.length - (inline ? marker.length : 0);

    undo.current.push(previous);
    redo.current = [];
    restore({ value: text, start: caret, end: caret });
  }

  return (
    <Box>
      <Text size="sm" fw={500}>
        Описание курса{" "}
        <Text span c="red">
          *
        </Text>
      </Text>
      <Tabs value={tab} onChange={setTab}>
        <Tabs.List>
          <Tabs.Tab value="edit">Редактирование</Tabs.Tab>
          <Tabs.Tab value="preview">Предпросмотр</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="edit">
          <Box bd="1px solid var(--mantine-color-default-border)">
            <Textarea
              aria-label="Описание курса"
              required
              aria-invalid={!!error}
              variant="unstyled"
              px="sm"
              autosize
              minRows={8}
              maxRows={22}
              ref={field}
              value={value}
              onBeforeInput={(e) => {
                before.current = snapshot(e.currentTarget);
              }}
              onChange={(e) => {
                const next = e.currentTarget;
                const previous = before.current;

                before.current = null;
                commit(
                  previous?.value === value
                    ? previous
                    : { value, start: value.length, end: value.length },
                  next.value,
                );
              }}
              onKeyDown={(e) => {
                if (!(e.ctrlKey || e.metaKey) || !["KeyZ", "KeyY"].includes(e.code)) {
                  return;
                }

                e.preventDefault();
                const backwards = e.code === "KeyZ" && !e.shiftKey;
                const next = (backwards ? undo : redo).current.pop();

                if (next) {
                  (backwards ? redo : undo).current.push(snapshot(e.currentTarget));
                  restore(next);
                }
              }}
            />
            <Group
              justify="space-between"
              gap="xs"
              p="xs"
              style={{ borderTop: "1px solid var(--mantine-color-default-border)" }}
            >
              <Group gap={2}>
                {formats.map(([label, Icon, marker]) => (
                  <Tooltip label={label} key={label}>
                    <ActionIcon
                      aria-label={label}
                      color="gray"
                      variant="subtle"
                      onClick={() => insert(marker)}
                    >
                      <Icon size={18} />
                    </ActionIcon>
                  </Tooltip>
                ))}
              </Group>
              <Group gap="xs">
                <Text c="dimmed" size="xs">
                  {lengthOf(value)} / 4000
                </Text>
                <EmojiPicker select={(emoji) => insert(emoji, true)} />
              </Group>
            </Group>
          </Box>
        </Tabs.Panel>
        <Tabs.Panel value="preview" py="md">
          <Markdown source={value} />
        </Tabs.Panel>
      </Tabs>
      {error && (
        <Text c="red" size="xs">
          {error}
        </Text>
      )}
    </Box>
  );
}
