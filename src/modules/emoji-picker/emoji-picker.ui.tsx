import { useState } from "react";
import { ActionIcon, Button, Popover, SimpleGrid } from "@mantine/core";
import { CaretDownIcon, SmileyIcon } from "@phosphor-icons/react";

export type EmojiPickerProps<T extends string> = {
  emojis: readonly T[];
  value?: NoInfer<T>;
  label: string;
  onSelect: (emoji: NoInfer<T>) => void;
};

export function EmojiPicker<const T extends string>({
  emojis,
  value,
  label,
  onSelect,
}: EmojiPickerProps<T>) {
  const [opened, set] = useState(false);
  const toggle = () => set(!opened);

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
        {value !== undefined ? (
          <Button
            variant="default"
            aria-label={label}
            onClick={toggle}
            rightSection={<CaretDownIcon size={14} />}
          >
            {value}
          </Button>
        ) : (
          <ActionIcon
            variant="subtle"
            color="gray"
            title={label}
            aria-label={label}
            onClick={toggle}
          >
            <SmileyIcon size={19} />
          </ActionIcon>
        )}
      </Popover.Target>
      <Popover.Dropdown>
        <SimpleGrid cols={6} spacing={4}>
          {emojis.map((icon) => (
            <ActionIcon
              variant="subtle"
              key={icon}
              aria-label={"Эмодзи " + icon}
              onClick={() => {
                set(false);
                onSelect(icon);
              }}
            >
              {icon}
            </ActionIcon>
          ))}
        </SimpleGrid>
      </Popover.Dropdown>
    </Popover>
  );
}
