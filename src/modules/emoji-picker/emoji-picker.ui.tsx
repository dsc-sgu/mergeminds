import { useDisclosure } from "@mantine/hooks";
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
  const [opened, { toggle, set, close }] = useDisclosure();

  return (
    <Popover opened={opened} onChange={set} position="bottom-start" shadow="md" trapFocus>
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
      <Popover.Dropdown p={8}>
        <SimpleGrid cols={Math.min(8, emojis.length)} spacing={4}>
          {emojis.map((icon) => (
            <ActionIcon
              variant="subtle"
              key={icon}
              size={32}
              fz={22}
              aria-label={"Эмодзи " + icon}
              onClick={() => {
                close();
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
