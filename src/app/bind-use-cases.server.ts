import type { Db } from "../modules/postgres/public.server.ts";
import { listUsers } from "../use-cases/auth/list-users.server.ts";
import { login } from "../use-cases/auth/login.server.ts";
import { logout } from "../use-cases/auth/logout.server.ts";
import { logoutAll } from "../use-cases/auth/logout-all.server.ts";
import { addGroup } from "../use-cases/courses/add-group.server.ts";
import { createCourse } from "../use-cases/courses/create.server.ts";
import { deleteCourse } from "../use-cases/courses/delete-course.server.ts";
import { deleteGroup } from "../use-cases/courses/delete-group.server.ts";
import { getCourse } from "../use-cases/courses/get.server.ts";
import { listCourses } from "../use-cases/courses/list.server.ts";
import { moveStudents } from "../use-cases/courses/move-students.server.ts";
import { removeStudents } from "../use-cases/courses/remove-students.server.ts";
import { removeTeacher } from "../use-cases/courses/remove-teacher.server.ts";
import { renameGroup } from "../use-cases/courses/rename-group.server.ts";
import { getCourseRoster } from "../use-cases/courses/roster.server.ts";
import { saveSettings } from "../use-cases/courses/save-settings.server.ts";
import { setStatus } from "../use-cases/courses/set-status.server.ts";
import { createCourseUpdater } from "../use-cases/courses/support/course-access.server.ts";
// plop:imports

export function bindUseCases(db: Db, now: () => Date) {
  const withCourse = createCourseUpdater(db, now);

  return {
    courses: {
      list: listCourses.bind(null, db),
      create: createCourse.bind(null, db, now),
      get: getCourse.bind(null, db),
      roster: getCourseRoster.bind(null, db),
      saveSettings: saveSettings.bind(null, withCourse),
      setStatus: setStatus.bind(null, withCourse),
      deleteCourse: deleteCourse.bind(null, withCourse),
      addGroup: addGroup.bind(null, withCourse),
      renameGroup: renameGroup.bind(null, withCourse),
      deleteGroup: deleteGroup.bind(null, withCourse),
      removeTeacher: removeTeacher.bind(null, withCourse),
      moveStudents: moveStudents.bind(null, withCourse),
      removeStudents: removeStudents.bind(null, withCourse),
    },
    auth: {
      listUsers: listUsers.bind(null, db),
      login: (userId: bigint, token: string | undefined) => login(db, userId, token, now),
      logout: logout.bind(null, db),
      logoutAll: logoutAll.bind(null, db),
    },
    // plop:actions
  };
}

export type UseCases = ReturnType<typeof bindUseCases>;
