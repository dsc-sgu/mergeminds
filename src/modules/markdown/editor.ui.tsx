import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ActionIcon, Box, Group, Tabs, Text, Textarea, Tooltip } from "@mantine/core";
import {
  TextBIcon,
  TextItalicIcon,
  TextHIcon,
  ListBulletsIcon,
  ListNumbersIcon,
} from "@phosphor-icons/react";
import { createHistory, format, insertText, type Snapshot } from "./editing.shared.ts";
import { lengthOf } from "../../domain/text.shared.ts";
import { Markdown } from "./markdown.ui.tsx";

const formats = [
  ["Жирный", TextBIcon, "**"],
  ["Курсив", TextItalicIcon, "*"],
  ["Заголовок", TextHIcon, "## "],
  ["Маркированный список", ListBulletsIcon, "- "],
  ["Нумерованный список", ListNumbersIcon, "1. "],
] as const;

function snapshot(field: HTMLTextAreaElement): Snapshot {
  return { value: field.value, start: field.selectionStart, end: field.selectionEnd };
}

export type MarkdownEditorApi = {
  insertText: (text: string) => void;
};

export type MarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  required?: boolean;
  error?: string;
  maxLength?: number;
  renderToolbarActions?: (api: MarkdownEditorApi) => ReactNode;
};

export function MarkdownEditor({
  value,
  onChange,
  label,
  required,
  error,
  maxLength,
  renderToolbarActions,
}: MarkdownEditorProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [history] = useState(createHistory);
  const before = useRef<Snapshot | null>(null);
  const [tab, setTab] = useState<string | null>("edit");
  const cursor = useRef<Snapshot | null>(null);

  function focus(next: Snapshot) {
    field.current?.focus();
    field.current?.setSelectionRange(next.start, next.end);
  }

  useLayoutEffect(() => {
    if (cursor.current) {
      focus(cursor.current);
      cursor.current = null;
    }
  });

  function restore(next: Snapshot) {
    if (next.value === field.current?.value) {
      focus(next);

      return;
    }

    cursor.current = next;
    onChange(next.value);
  }

  function edit(transform: (selection: Snapshot) => Snapshot) {
    if (!field.current) {
      return;
    }

    const previous = snapshot(field.current);
    const next = transform(previous);

    if (next.value !== previous.value) {
      history.record(previous);
    }

    restore(next);
  }

  const api: MarkdownEditorApi = {
    insertText: (text) => edit((selection) => insertText(selection, text)),
  };

  return (
    <Box>
      <Text size="sm" fw={500}>
        {label}
        {required && (
          <Text span c="red">
            {" "}
            *
          </Text>
        )}
      </Text>
      <Tabs value={tab} onChange={setTab}>
        <Tabs.List>
          <Tabs.Tab value="edit">Редактирование</Tabs.Tab>
          <Tabs.Tab value="preview">Предпросмотр</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="edit">
          <Box bd="1px solid var(--mantine-color-default-border)">
            <Textarea
              aria-label={label}
              required={required}
              error={tab === "edit" ? error : undefined}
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
                history.record(
                  previous?.value === value
                    ? previous
                    : { value, start: value.length, end: value.length },
                );
                onChange(next.value);
              }}
              onKeyDown={(e) => {
                if (!(e.ctrlKey || e.metaKey) || !["KeyZ", "KeyY"].includes(e.code)) {
                  return;
                }

                e.preventDefault();
                const backwards = e.code === "KeyZ" && !e.shiftKey;
                const current = snapshot(e.currentTarget);
                const next = backwards ? history.undo(current) : history.redo(current);

                if (next) {
                  restore(next);
                }
              }}
            />
            <Toolbar
              value={value}
              maxLength={maxLength}
              api={api}
              renderToolbarActions={renderToolbarActions}
              onFormat={(marker) => edit((selection) => format(selection, marker))}
            />
          </Box>
        </Tabs.Panel>
        <Tabs.Panel value="preview" py="md">
          <Markdown source={value} />
        </Tabs.Panel>
      </Tabs>
      {tab === "preview" && error && (
        <Text c="red" size="xs">
          {error}
        </Text>
      )}
    </Box>
  );
}

function Toolbar({
  value,
  maxLength,
  api,
  renderToolbarActions,
  onFormat,
}: Pick<MarkdownEditorProps, "value" | "maxLength" | "renderToolbarActions"> & {
  api: MarkdownEditorApi;
  onFormat: (marker: string) => void;
}) {
  return (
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
              onClick={() => onFormat(marker)}
            >
              <Icon size={18} />
            </ActionIcon>
          </Tooltip>
        ))}
      </Group>
      <Group gap="xs">
        {maxLength !== undefined && (
          <Text c="dimmed" size="xs">
            {lengthOf(value)} / {maxLength}
          </Text>
        )}
        {renderToolbarActions?.(api)}
      </Group>
    </Group>
  );
}
