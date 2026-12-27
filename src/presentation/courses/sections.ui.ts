import { ChalkboardTeacherIcon, GearSixIcon, UsersIcon } from "@phosphor-icons/react";
import { courseBreadcrumb, type Summary } from "./client.ui.ts";

const staffSections = [
  { id: "students", label: "Студенты", icon: "members", TabIcon: UsersIcon },
  { id: "teachers", label: "Преподаватели", icon: "members", TabIcon: ChalkboardTeacherIcon },
  { id: "settings", label: "Настройки", icon: "settings", TabIcon: GearSixIcon },
] as const;

export function isCourseSection(value: string) {
  return staffSections.some(({ id }) => id === value);
}

export function getCourseManagementSections(course: Summary) {
  if (course.role === "student") {
    return [];
  }

  const base = courseBreadcrumb(course).href;

  return staffSections.map((section) => ({ ...section, href: base + "/" + section.id }));
}
