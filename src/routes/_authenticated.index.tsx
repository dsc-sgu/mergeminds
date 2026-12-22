import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Box, Button, Group, Stack, Text, TextInput, Title, UnstyledButton } from "@mantine/core";
import { MagnifyingGlassIcon, ArrowRightIcon, PlusIcon } from "@phosphor-icons/react";
import { rpc, courseBreadcrumb } from "../presentation/courses/client.ui.ts";
import { Draft } from "../presentation/courses/status.ui.tsx";
import "../presentation/courses/courses.css";

export const Route = createFileRoute("/_authenticated/")({ component: Home });
const labels = { owner: "Владелец", teacher: "Преподаватель", student: "Студент" };

function Home() {
  const { data } = useSuspenseQuery(rpc.list.queryOptions());
  const [query, set] = useState("");
  const navigate = useNavigate();
  const visible = data.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Stack gap="xl" className="course-page">
      <Group justify="space-between" align="baseline">
        <Title order={2}>Мои курсы</Title>
        <Button
          variant="default"
          leftSection={<PlusIcon size={16} />}
          onClick={() => void navigate({ to: "/courses/new" })}
        >
          Создать курс
        </Button>
      </Group>
      <TextInput
        placeholder="Поиск по названию"
        aria-label="Поиск по названию"
        leftSection={<MagnifyingGlassIcon size={16} />}
        value={query}
        onChange={(e) => set(e.currentTarget.value)}
      />
      <Stack gap={0}>
        {visible.map((c) => (
          <UnstyledButton
            component={Link}
            key={c.id}
            to={courseBreadcrumb(c).href}
            className="course-row"
          >
            <Group wrap="nowrap">
              <Text size="xl">{c.emoji}</Text>
              <Box flex={1} miw={0}>
                <Text size="sm" fw={500}>
                  {c.name}
                </Text>
                <Text size="xs" c="dimmed">
                  {labels[c.role]}
                </Text>
              </Box>
              {c.status === "draft" && <Draft />}
              <ArrowRightIcon size={16} />
            </Group>
          </UnstyledButton>
        ))}
      </Stack>
      {!visible.length && (
        <Text c="dimmed">
          {data.length
            ? "Курсы не найдены. Попробуйте другое название."
            : "У вас пока нет курсов. Создайте первый курс."}
        </Text>
      )}
    </Stack>
  );
}
