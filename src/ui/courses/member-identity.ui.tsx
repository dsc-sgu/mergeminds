import { Box, Text } from "@mantine/core";

export function MemberIdentity({ person }: { person: { fullName: string; email: string } }) {
  return (
    <Box miw={0} style={{ overflowWrap: "anywhere" }}>
      <Text size="sm">{person.fullName}</Text>
      <Text size="xs" c="dimmed">
        {person.email}
      </Text>
    </Box>
  );
}
