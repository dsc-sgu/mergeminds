import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ActionIcon, Group, Stack, Text, Title } from "@mantine/core";
import { TrashIcon } from "@phosphor-icons/react";
import { CourseConfirmation } from "../shared/confirmation.ui.tsx";
import { useRemoveTeacher } from "./roster-mutations.ui.tsx";
import { notifySuccess } from "../shared/notices.ui.ts";
import { rosterQuery, type CourseOutputs, type ManageableCourse } from "../client.ui.ts";
import { MemberIdentity } from "./member-identity.ui.tsx";

type Teacher = CourseOutputs["roster"]["teachers"][number];

export function Teachers({ course }: { course: ManageableCourse }) {
  const {
    data: { teachers },
  } = useSuspenseQuery(rosterQuery(course.id));
  const [teacherToRemove, setTeacherToRemove] = useState<Teacher>();
  const removeTeacher = useRemoveTeacher();

  return (
    <Stack maw={680}>
      <Title order={3}>Преподаватели</Title>
      {teachers.map((t) => (
        <Group
          key={t.id}
          style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}
          pb="sm"
        >
          <MemberIdentity person={t} />
          <Text size="xs" c="dimmed">
            {t.role === "owner" ? "Владелец" : "Преподаватель"}
          </Text>
          {course.role === "owner" && t.role === "teacher" && (
            <ActionIcon
              aria-label={"Удалить преподавателя: " + t.fullName + " " + t.email}
              color="red"
              variant="subtle"
              disabled={removeTeacher.isPending}
              onClick={() => setTeacherToRemove(t)}
            >
              <TrashIcon size={17} />
            </ActionIcon>
          )}
        </Group>
      ))}
      {teacherToRemove && (
        <CourseConfirmation
          title="Удалить преподавателя"
          isPending={removeTeacher.isPending}
          cancel={() => setTeacherToRemove(undefined)}
          confirm={() => {
            if (removeTeacher.isPending) {
              return;
            }

            removeTeacher.mutate(
              {
                courseId: course.id,
                membershipId: teacherToRemove.id,
                expectedVersion: teacherToRemove.version,
              },
              {
                onSettled: () => setTeacherToRemove(undefined),
                onSuccess: () => notifySuccess("Преподаватель удалён"),
              },
            );
          }}
        >
          <MemberIdentity person={teacherToRemove} />
          <Text mt="md">Преподаватель потеряет доступ к курсу.</Text>
        </CourseConfirmation>
      )}
    </Stack>
  );
}
