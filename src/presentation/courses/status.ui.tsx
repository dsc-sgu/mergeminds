import { Group, Text } from "@mantine/core";
import { CircleDashedIcon } from "@phosphor-icons/react";

export function Draft() {
  return (
    <Group gap={6} c="dimmed" wrap="nowrap">
      <CircleDashedIcon size={17} />
      <Text size="sm">В подготовке</Text>
    </Group>
  );
}
