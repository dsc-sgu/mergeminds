import { type ReactNode, useState } from "react";
import { ActionIcon, Box, Group, Tabs, Text, Textarea, Tooltip } from "@mantine/core";
import {
  TextBIcon,
  TextItalicIcon,
  TextHIcon,
  ListBulletsIcon,
  ListNumbersIcon,
} from "@phosphor-icons/react";
import { useTextEditing } from "./use-text-editing.ui.ts";
import { lengthOf } from "../../domain/text.shared.ts";
import { Markdown } from "./markdown.ui.tsx";

const formats = [
  ["Жирный", TextBIcon, "**"],
  ["Курсив", TextItalicIcon, "*"],
  ["Заголовок", TextHIcon, "## "],
  ["Маркированный список", ListBulletsIcon, "- "],
  ["Нумерованный список", ListNumbersIcon, "1. "],
] as const;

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
  const [tab, setTab] = useState<string | null>("edit");
  const { field, inputProps, insertText, format } = useTextEditing(value, onChange);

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
              {...inputProps}
            />
            <Toolbar
              value={value}
              maxLength={maxLength}
              api={{ insertText }}
              renderToolbarActions={renderToolbarActions}
              onFormat={format}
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
