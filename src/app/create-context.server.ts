import type { Db } from "../modules/postgres/public.server.ts";
import { createSessionCookie, type CookieAdapter } from "../presentation/auth/cookie.server.ts";
import { listUsers } from "../use-cases/auth/list-users.server.ts";
import { login } from "../use-cases/auth/login.server.ts";
import { logout } from "../use-cases/auth/logout.server.ts";
import { logoutAll } from "../use-cases/auth/logout-all.server.ts";
import { resolveSession } from "../use-cases/auth/resolve-session.server.ts";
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
import { createCourseUpdater } from "../use-cases/courses/with-course-for-update.server.ts";
// plop:imports

type Dependencies = {
  db: Db;
  now: () => Date;
  requestUrl: string;
  isProduction: boolean;
  cookies: CookieAdapter;
};

export async function createContext({ db, now, requestUrl, isProduction, cookies }: Dependencies) {
  const sessionCookie = createSessionCookie(cookies, { requestUrl, isProduction });
  const user = await resolveSession(db, sessionCookie.token, now());
  const withCourse = createCourseUpdater(db, now);

  return {
    user,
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
    sessionCookie,
    auth: {
      listUsers: () => listUsers(db),
      login: (userId: bigint, token: string | undefined) => login(db, userId, token, now),
      logout: (token: string | undefined) => logout(db, token),
      logoutAll: (userId: bigint) => logoutAll(db, userId),
    },
    // plop:actions
  };
}
