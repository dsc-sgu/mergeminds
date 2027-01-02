import { expectMarkdown, expectSelection } from "../helpers/markdown";
import { connect } from "@/modules/postgres/public.server.ts";
import type { Locator, Page, Route } from "@playwright/test";
import { activateMutation, test, expect } from "../helpers/network";

function database() {
  if (!process.env.DATABASE_URL) {
    throw new Error("Задайте DATABASE_URL для E2E");
  }

  return connect(process.env.DATABASE_URL);
}

const created = new Set<string>();

test.afterEach(async () => {
  if (!created.size) {
    return;
  }

  const { pool } = database();

  try {
    for (const id of created) {
      await pool.query("delete from memberships where course_id=$1", [id]);
      await pool.query("delete from student_groups where course_id=$1", [id]);
      await pool.query("delete from courses where id=$1", [id]);
    }

    created.clear();
  } finally {
    await pool.end();
  }
});

async function login(page: Page, name = "Анна Иванова") {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page.getByRole("heading", { name: "Мои курсы" })).toBeVisible();
}

test("создание, поиск, разметка и открытие", async ({ page }) => {
  await login(page);
  const title = "Практикум " + crypto.randomUUID();
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  await button("Создать курс").click();
  const name = page.getByLabel("Название курса");
  const source = page.getByRole("textbox", { name: "Описание курса" });

  await name.fill(title);
  await source.fill("Книга");
  await source.press("Control+a");
  await button("Жирный").click();
  await expectMarkdown(source, "**Книга**");

  await source.press("Control+z");
  await expectMarkdown(source, "Книга");
  await source.press("Control+Shift+z");
  await expectMarkdown(source, "**Книга**");

  await page.getByRole("tab", { name: "Предпросмотр" }).click();
  await expect(page.locator("strong", { hasText: "Книга" })).toBeVisible();
  await button("Создать курс").click();

  await expect(page).toHaveURL(/\/courses\/\d+$/);
  await expect(page.locator("main strong", { hasText: "Книга" })).toBeVisible();
  created.add(new URL(page.url()).pathname.split("/")[2]);

  const notice = page.getByRole("status").filter({ hasText: "Курс создан" });

  await expect(page.locator('[data-position="top-right"]').getByText("Курс создан")).toBeVisible();
  await notice.getByRole("button", { name: "Закрыть уведомление" }).click();
  await expect(notice).toHaveCount(0);

  await page.getByRole("tab", { name: "Настройки" }).click();
  await button("Открыть курс").click();
  const modal = page.getByRole("dialog");

  await expect(modal.getByRole("button", { name: "Отмена" })).toBeFocused();
  const open = modal.getByRole("button", { name: "Открыть курс" });

  await expect(open).toHaveText("Открыть курс (3 с.)");
  await expect(open).toBeDisabled();
  await expect(open).toHaveText("Открыть курс (2 с.)");
  await modal.getByRole("button", { name: "Отмена" }).click();
  await button("Открыть курс").click();

  for (const seconds of [3, 2, 1]) {
    await expect(open).toHaveText(`Открыть курс (${seconds} с.)`);
    await expect(open).toBeDisabled();
  }

  await expect(open).toHaveText("Открыть курс");
  await expect(open).toBeEnabled();
  await open.click();

  await expect(button("Вернуть в подготовку")).toBeEnabled();
  await page.goto("/");
  await page.getByPlaceholder("Поиск по названию").fill(title);
  await expect(page.locator("main").getByText(title)).toBeVisible();
});

async function expectRemovalCountdown(button: Locator, label: string) {
  for (const seconds of [2, 1]) {
    await expect(button).toHaveText(`${label} (${seconds} с.)`);
    await expect(button).toBeDisabled();
  }

  await expect(button).toHaveText(label);
  await expect(button).toBeEnabled();
}

test("создание и удаление подгруппы блокируют переименование до ответа", async ({
  page,
  holdRequest,
}) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/students");
  const add = page.getByRole("button", { name: "Добавить подгруппу" });
  const rename = page.getByRole("button", { name: "Переименовать Подгруппа 1" });
  const remove = page.getByRole("button", { name: "Удалить Подгруппа 2" });

  for (const [operation, button] of [
    ["addGroup", add],
    ["deleteGroup", remove],
  ] as const) {
    const request = await holdRequest("**/rpc/courses/" + operation);

    try {
      await button.click();
      await request.requested;
      await expect(add).toBeDisabled();
      await expect(rename).toBeDisabled();
    } finally {
      request.release();
    }

    await expect(rename).toBeEnabled();
  }

  await expect(remove).toHaveCount(0);
});

test("переименование блокирует изменения подгрупп только в своём курсе", async ({
  page,
  holdRequest,
}) => {
  const first = await fixture();
  const second = await fixture();

  await login(page);
  const openStudents = async (id: string) => {
    await page.locator(`main a[href="/courses/${id}"]`).click();
    await page.getByRole("tab", { name: "Студенты" }).click();
  };
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const add = button("Добавить подгруппу");
  const rename = button("Переименовать Подгруппа 1");
  const remove = button("Удалить Подгруппа 2");

  await openStudents(first);
  await add.click();
  await expect(remove).toBeEnabled();
  const request = await holdRequest("**/rpc/courses/renameGroup");

  try {
    await button("Переименовать Подгруппа 2").click();
    const field = page.getByLabel("Название подгруппы");

    await field.fill("Практика");
    await field.press("Enter");
    await request.requested;

    await expect(add).toBeDisabled();
    await expect(rename).toBeDisabled();
    await expect(remove).toBeDisabled();
    await expect(button("Подгруппа 1")).toBeEnabled();

    await page.goBack();
    await page.goBack();
    await openStudents(second);
    await expect(add).toBeEnabled();
    await expect(rename).toBeEnabled();

    await page.goBack();
    await page.goBack();
    await openStudents(first);
    await expect(add).toBeDisabled();
    await expect(rename).toBeDisabled();
    await expect(remove).toBeDisabled();
  } finally {
    request.release();
  }

  await expect(button("Практика")).toBeVisible();
  await expect(add).toBeEnabled();
  await expect(rename).toBeEnabled();
  await expect(button("Удалить Практика")).toBeEnabled();
});

test("клики по краям ячеек выделяют студента, а меню не меняет выбор", async ({ page }) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/students");
  const row = page.getByRole("row").filter({ hasText: "ivan@example.test" });
  const cells = row.getByRole("cell");
  const checkbox = row.getByRole("checkbox");
  const padding = { position: { x: 2, y: 2 } };

  await row.getByText("Иван Петров").dblclick({ position: { x: 10, y: 10 } });
  await expect(checkbox).not.toBeChecked();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");

  await cells.first().click(padding);
  await expect(checkbox).toBeChecked();
  await cells.last().click(padding);
  await expect(checkbox).not.toBeChecked();
  await checkbox.click();
  await expect(checkbox).toBeChecked();

  await row.getByRole("button", { name: /Действия:/ }).click();
  await expect(checkbox).toBeChecked();
  await page.getByRole("menuitem", { name: "Исключить из курса" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Отмена" }).click();
  await expect(checkbox).toBeChecked();
});

test("подгруппы и выбор студентов", async ({ page, holdRequest }) => {
  await login(page);
  const id = await fixture();

  await page.goto("/courses/" + id + "/students");
  const trash = page.getByRole("button", { name: "Удалить Подгруппа 1" });

  await expect(trash).toBeDisabled();
  await trash.hover({ force: true });
  await expect(
    page.getByRole("tooltip", { name: "Нельзя удалить последнюю подгруппу" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Добавить подгруппу" }).click();
  await page.getByRole("button", { name: "Переименовать Подгруппа 2" }).click();
  const field = page.getByLabel("Название подгруппы");

  await expect(field).toBeFocused();
  await field.fill("А".repeat(31));
  await field.press("Enter");
  await expect(page.getByText("Не более 30 символов")).toBeVisible();

  await field.fill(" подгруппа 1 ");
  await field.press("Enter");
  await expect(page.getByText("Подгруппа с таким названием уже есть")).toBeVisible();

  await expect(page.getByText("Не удалось сохранить изменения")).toHaveCount(0);

  await field.fill("  Практика  ");
  await expect(page.getByText("Подгруппа с таким названием уже есть")).toHaveCount(0);
  await field.press("Enter");
  await expect(page.getByRole("button", { name: "Практика", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Переименовать Практика" }).click();
  await expect(field).toHaveValue("Практика");
  await field.press("Escape");

  const row = page.getByRole("row").filter({ hasText: "ivan@example.test" });
  const position = await row.boundingBox();

  await expect(trash).toBeDisabled();
  await trash.hover({ force: true });
  await expect(trash).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.getByRole("tooltip", { name: "В подгруппе есть студенты" })).toBeVisible();

  await row.click();
  await expect(row.getByRole("checkbox")).toBeChecked();
  expect((await row.boundingBox())?.y).toEqual(position?.y);

  await page.getByPlaceholder("Подгруппа").click();
  await expect(page.getByRole("option", { name: "Подгруппа 1" })).toHaveCount(0);
  await page.getByRole("option", { name: "Практика" }).click();
  await page.getByRole("button", { name: "Перевести", exact: true }).click();

  await expect(row).toContainText("Практика");
  await expect(page.getByText("Перевод выполнен")).toBeVisible();
  await expect(row.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByText(/Выделение снято/)).toHaveCount(0);

  await page.getByRole("button", { name: "Подгруппа 1", exact: true }).click();
  await expect(page).toHaveURL(/students\?groupId=\d+$/);
  await expect(trash).toBeEnabled();
  await trash.click();

  await expect(page.getByText("Подгруппа удалена")).toBeVisible();
  await expect(page).toHaveURL(/\/students$/);
  await expect(page.getByRole("button", { name: "Подгруппа 1", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Удалить Практика" })).toBeDisabled();
  await expect(row).toBeVisible();

  const exclude = page.getByRole("button", { name: "Исключить из курса", exact: true });
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Исключить из курса" });

  await row.getByRole("button", { name: /Действия:/ }).click();
  await page.getByRole("menuitem", { name: "Исключить из курса" }).click();
  await expectRemovalCountdown(confirm, "Исключить из курса");
  await dialog.getByRole("button", { name: "Отмена" }).click();

  await page.getByRole("checkbox", { name: "Выбрать всех в списке" }).check();
  await exclude.click();
  await expect(dialog).toContainText("ivan@example.test");
  await expect(confirm).toHaveText("Исключить из курса (1 с.)");
  await dialog.getByRole("button", { name: "Отмена" }).click();

  await exclude.click();
  await expectRemovalCountdown(confirm, "Исключить из курса");

  // Состав уже обновлён, а собственная мутация ещё ждёт данные курса.
  const details = await holdRequest("**/rpc/courses/get");

  try {
    await confirm.click();
    await details.requested;
    await expect(page.getByText("Студентов пока нет")).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(page.getByText(/Выделение снято/)).toHaveCount(0);
  } finally {
    details.release();
  }

  await expect(row).toHaveCount(0);
  await expect(page.getByText("Участие прекращено")).toBeVisible();
  await expect(page.getByText(/Выделение снято/)).toHaveCount(0);
});

async function openRosterInTwoTabs(page: Page, id: string) {
  const path = "/courses/" + id + "/students";

  await login(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Добавить подгруппу" }).click();
  const deleteSecond = page.getByRole("button", { name: "Удалить Подгруппа 2" });

  await expect(deleteSecond).toBeEnabled();
  const other = await page.context().newPage();

  await other.goto(path);

  return { other, deleteSecond };
}

async function refreshRosterOnFocus(page: Page) {
  const refreshed = page.waitForResponse("**/rpc/courses/roster", { timeout: 5000 });

  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
  await refreshed;
}

for (const action of ["перевод", "исключение"]) {
  test(`выделение снимается с предупреждением после обновления состава: ${action} в другой вкладке`, async ({
    page,
  }) => {
    const id = await fixture();

    await page.clock.install();

    const { other } = await openRosterInTwoTabs(page, id);
    const checkbox = page.getByRole("checkbox", { name: /Выбрать:/ });

    await checkbox.check();
    await other.getByRole("button", { name: /Действия:/ }).click();
    if (action === "перевод") {
      await other.getByRole("menuitem", { name: "Перевести в «Подгруппа 2»" }).click();
      await expect(other.getByText("Перевод выполнен")).toBeVisible();
    } else {
      await other.getByRole("menuitem", { name: "Исключить из курса" }).click();
      await other.getByRole("dialog").getByRole("button", { name: "Исключить из курса" }).click();
      await expect(other.getByText("Участие прекращено")).toBeVisible();
    }

    await expect(checkbox).toBeChecked();
    await refreshRosterOnFocus(page);

    const warning = page
      .getByRole("alert")
      .filter({ hasText: "Выделение снято, потому что изменился список студентов." });

    await expect(warning).toHaveCount(1);
    await expect(page.getByText(/Выбрано:/)).toBeHidden();
    await page.clock.runFor(5000);
    await expect(warning).toBeVisible();
    await warning.getByRole("button", { name: "Закрыть уведомление" }).click();
    await expect(warning).toHaveCount(0);

    if (action === "перевод") {
      await expect(checkbox).not.toBeChecked();
      await checkbox.check();
      await expect(page.getByText("Выбрано: 1")).toBeVisible();
    } else {
      await expect(page.getByText("Студентов пока нет")).toBeVisible();
    }
  });
}

test("выделение и цель сохраняются при ошибках перевода и исключения", async ({ page }) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/students");
  const checkbox = page.getByRole("checkbox", { name: /Выбрать:/ });
  const target = page.getByPlaceholder("Подгруппа");

  await checkbox.check();
  await page.getByRole("button", { name: "Добавить подгруппу" }).click();
  await page.getByRole("button", { name: "Переименовать Подгруппа 2" }).click();
  await page.getByLabel("Название подгруппы").fill("Практика");
  await page.getByLabel("Название подгруппы").press("Enter");

  await expect(page.getByRole("button", { name: "Практика", exact: true })).toBeVisible();
  await expect(checkbox).toBeChecked();
  await target.click();
  await page.getByRole("option", { name: "Практика" }).click();
  await page.route("**/rpc/courses/moveStudents", (route) => route.fulfill({ status: 500 }));
  await page.getByRole("button", { name: "Перевести", exact: true }).click();

  const error = page.getByText("Не удалось сохранить изменения");

  await expect(error).toBeVisible();
  await expect(checkbox).toBeChecked();
  await expect(target).toHaveValue("Практика");
  await page
    .getByRole("alert")
    .filter({ hasText: "Не удалось сохранить изменения" })
    .getByRole("button", { name: "Закрыть уведомление" })
    .click();
  await expect(error).toBeHidden();

  await page.route("**/rpc/courses/removeStudents", (route) => route.abort());
  await page.getByRole("button", { name: "Исключить из курса" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Исключить из курса" }).click();

  await expect(error).toBeVisible();
  await expect(checkbox).toBeChecked();
  await expect(target).toHaveValue("Практика");
  await expect(page.getByText(/Выделение снято/)).toHaveCount(0);
});

test("конфликт удаления подгруппы обновляет состав после изменений в другой вкладке", async ({
  page,
}) => {
  const id = await fixture();
  const { other, deleteSecond } = await openRosterInTwoTabs(page, id);

  await other.getByRole("button", { name: /Действия:/ }).click();
  await other.getByRole("menuitem", { name: "Перевести в «Подгруппа 2»" }).click();
  await expect(other.getByText("Перевод выполнен")).toBeVisible();

  await deleteSecond.click();
  await expect(page.getByText("Сначала переведите или исключите студентов.")).toBeVisible();
  await expect(deleteSecond).toBeDisabled();
  await expect(page.getByRole("row").filter({ hasText: "ivan@example.test" })).toContainText(
    "Подгруппа 2",
  );

  await other.getByRole("button", { name: "Удалить Подгруппа 1" }).click();
  await expect(other.getByText("Подгруппа удалена")).toBeVisible();

  const deleteFirst = page.getByRole("button", { name: "Удалить Подгруппа 1" });

  await deleteFirst.click();
  await expect(
    page.getByText("Состав курса изменился. Проверьте список и повторите действие."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Обновить состав" }).click();
  await expect(page.getByText(/Состав курса изменился/)).toBeHidden();
  await expect(deleteFirst).toHaveCount(0);
});

test("нельзя удалить подгруппу, ставшую последней после изменений в другой вкладке", async ({
  page,
}) => {
  const id = await fixture("teacher");
  const { other, deleteSecond } = await openRosterInTwoTabs(page, id);

  await other.getByRole("button", { name: "Удалить Подгруппа 1" }).click();
  await expect(other.getByText("Подгруппа удалена")).toBeVisible();

  await deleteSecond.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Нельзя удалить последнюю подгруппу" }),
  ).toBeVisible();
  await expect(deleteSecond).toBeDisabled();
  await expect(page.getByRole("button", { name: "Подгруппа 1", exact: true })).toHaveCount(0);
});

test("фильтр подгрупп сохраняется в URL и сбрасывает выбор при навигации", async ({ page }) => {
  const id = await fixture();
  const path = "/courses/" + id + "/students";

  await login(page);
  await page.goto(path);
  const first = page.getByRole("button", { name: "Подгруппа 1", exact: true });
  const all = page.getByRole("button", { name: "Все подгруппы" });
  const checkbox = page.getByRole("checkbox", { name: /Выбрать:/ });

  await expect(all).toHaveAttribute("aria-pressed", "true");
  await first.click();
  await expect(page).toHaveURL(/students\?groupId=\d+$/);
  await page.reload();
  await expect(first).toHaveAttribute("aria-pressed", "true");

  await checkbox.check();
  await all.click();
  await expect(checkbox).not.toBeChecked();
  await expect(page.getByText(/Выделение снято/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/students$/);

  await checkbox.check();
  await page.goBack();

  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(checkbox).not.toBeChecked();
  await expect(page.getByText(/Выделение снято/)).toHaveCount(0);

  await page.goto(path + "?groupId=invalid");
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(checkbox).toBeVisible();
  await checkbox.check();
  await expect(page.getByPlaceholder("Подгруппа")).toBeDisabled();
});

test("смена подгруппы во время перевода сохраняет блокировку и уведомление", async ({
  page,
  holdRequest,
}) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/students");
  await page.getByRole("button", { name: "Добавить подгруппу" }).click();
  await page.getByRole("checkbox", { name: /Выбрать:/ }).check();
  await page.getByPlaceholder("Подгруппа").click();
  await page.getByRole("option", { name: "Подгруппа 2" }).click();

  const move = await holdRequest("**/rpc/courses/moveStudents");

  try {
    await page.getByRole("button", { name: "Перевести", exact: true }).click();
    await move.requested;
    await page.getByRole("button", { name: "Подгруппа 1", exact: true }).click();

    await expect(page.getByRole("checkbox", { name: /Выбрать:/ })).not.toBeChecked();
    await expect(page.getByRole("button", { name: /Действия:/ })).toBeDisabled();
  } finally {
    move.release();
  }

  await expect(page.getByText("Перевод выполнен")).toBeVisible();
  await expect(page.getByText("Студентов пока нет")).toBeVisible();
  await expect(page.getByText(/Выделение снято/)).toHaveCount(0);
});

test("массовый перевод исключает все исходные подгруппы и сбрасывает недоступную цель", async ({
  page,
}) => {
  const id = await fixture();
  const { pool } = database();
  const email = crypto.randomUUID() + "@example.test";

  try {
    await pool.query(
      `with student as (
        insert into users(full_name,email,created_at,updated_at)
        values ('Ольга Орлова',$2,now(),now()) returning id
      ), second_group as (
        insert into student_groups(course_id,name,name_key)
        values ($1,'Практика','практика') returning id
      )
      insert into memberships(course_id,user_id,role,group_id)
      select $1,student.id,'student',second_group.id from student,second_group`,
      [id, email],
    );

    await login(page);
    await page.goto("/courses/" + id + "/students");
    await page.getByRole("button", { name: "Добавить подгруппу" }).click();
    await expect(page.getByText("Подгруппа создана")).toBeVisible();

    const selectAll = page.getByRole("checkbox", { name: "Выбрать всех в списке" });
    const second = page.getByRole("row").filter({ hasText: email });

    await selectAll.check();
    await expect(page.getByText("Выбрано: 2")).toBeVisible();
    await selectAll.uncheck();
    await expect(page.getByText(/Выбрано:/)).toBeHidden();

    await selectAll.check();
    await second.getByRole("checkbox").uncheck();
    await expect(page.getByText("Выбрано: 1")).toBeVisible();

    const target = page.getByPlaceholder("Подгруппа");

    await expect(target).toBeEnabled();
    await target.click();
    await expect(page.getByRole("option")).toHaveText(["Практика", "Подгруппа 3"]);
    await page.getByRole("option", { name: "Практика" }).click();
    await expect(page.getByRole("button", { name: "Перевести", exact: true })).toBeEnabled();

    const other = await page.context().newPage();

    await other.goto("/courses/" + id + "/students");
    await other.getByRole("row").filter({ hasText: email }).getByRole("button").click();
    await other.getByRole("menuitem", { name: "Перевести в «Подгруппа 3»" }).click();
    await expect(other.getByText("Перевод выполнен")).toBeVisible();
    await refreshRosterOnFocus(page);

    await expect(second).toContainText("Подгруппа 3");
    await expect(page.getByText("Выбрано: 1")).toBeVisible();
    await expect(target).toHaveValue("Практика");
    await expect(page.getByText(/Выделение снято/)).toHaveCount(0);

    await target.click();
    await page.getByRole("option", { name: "Подгруппа 3" }).click();
    await second.click();

    await expect(target).toHaveValue("");
    await expect(page.getByRole("button", { name: "Перевести", exact: true })).toBeDisabled();
    await target.click();
    await expect(page.getByRole("option")).toHaveText(["Практика"]);

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Исключить из курса" }).click();
    await expect(page.getByRole("dialog")).toContainText(email);
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Исключить из курса" }),
    ).toBeEnabled();

    await other.getByRole("row").filter({ hasText: email }).getByRole("button").click();
    await other.getByRole("menuitem", { name: "Перевести в «Практика»" }).click();
    await expect(other.getByRole("row").filter({ hasText: email })).toContainText("Практика");
    await refreshRosterOnFocus(page);

    await expect(page.getByText(/Выделение снято/)).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  } finally {
    await pool.query("delete from memberships where course_id=$1", [id]);
    await pool.query("delete from users where email=$1", [email]);
    await pool.end();
  }
});

async function fixture(role = "student") {
  const { pool } = database();

  try {
    const {
      rows: [{ id }],
    } = await pool.query(
      "insert into courses(name,emoji,description) values($1,'📚','Скрытый текст') returning id",
      ["Практикум " + crypto.randomUUID()],
    );

    created.add(id);
    const {
      rows: [group],
    } = await pool.query(
      "insert into student_groups(course_id,name,name_key) values($1,'Подгруппа 1','подгруппа 1') returning id",
      [id],
    );

    await pool.query(
      "insert into memberships(course_id,user_id,role) select $1,id,'owner' from users where email='anna@example.test'",
      [id],
    );
    await pool.query(
      "insert into memberships(course_id,user_id,role,group_id) select $1,id,$2,$3 from users where email='ivan@example.test'",
      [id, role, role === "student" ? group.id : null],
    );

    return String(id);
  } finally {
    await pool.end();
  }
}

test("скрытая боковая панель не открывается при смене вкладок курса", async ({ page }) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id);

  const toggle = page.getByRole("button", { name: "Переключить навигацию" });
  const sidebar = page.getByRole("complementary");

  await toggle.click();
  await expect(sidebar).toBeHidden();

  await page.getByRole("tab", { name: "Настройки" }).click();
  await expect(page).toHaveURL("/courses/" + id + "/settings");
  await expect(sidebar).toBeHidden();

  await page.getByRole("tab", { name: "О курсе" }).click();
  await expect(page).toHaveURL("/courses/" + id);
  await expect(sidebar).toBeHidden();

  await toggle.click();
  await expect(sidebar).toBeVisible();
});

test("список курсов центрируется в доступной области с панелью и без неё", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await login(page);
  const search = page.getByPlaceholder("Поиск по названию");
  const toggle = page.getByRole("button", { name: "Переключить навигацию" });

  for (const expanded of [true, false]) {
    await expect(toggle).toHaveAttribute("aria-expanded", String(expanded));
    const offset = await search.evaluate((input) => {
      const box = input.getBoundingClientRect();
      const main = input.closest("main")!.getBoundingClientRect();

      return Math.abs(box.left - main.left - (main.right - box.right));
    });

    expect(offset).toBeLessThan(1);
    await toggle.click();
  }
});

test("отзыв прав при сохранении не вызывает конфликт настроек", async ({ page }) => {
  const id = await fixture("teacher");

  await login(page, "Иван Петров");
  await page.goto("/courses/" + id + "/settings");
  const description = page.getByRole("textbox", { name: "Описание курса" });

  await description.fill("Мои правки");
  const { pool } = database();

  try {
    await pool.query("delete from memberships where course_id=$1 and role='teacher'", [id]);
  } finally {
    await pool.end();
  }

  await page.getByRole("button", { name: "Применить изменения" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Нет доступа" })).toBeVisible();
  await expect(page.getByText("Загрузить новые настройки")).toHaveCount(0);
  await expectMarkdown(description, "Мои правки");
});

test("конфликт настроек сохраняет Markdown до явной перезагрузки", async ({ page, browser }) => {
  const id = await fixture("teacher");
  const path = "/courses/" + id + "/settings";

  await login(page);
  await page.goto(path);
  const other = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });

  try {
    await activateMutation(other.context());
    await login(other, "Иван Петров");
    await other.goto(path);
    const source = other.getByRole("textbox", { name: "Описание курса" });

    await expectMarkdown(source, "Скрытый текст");

    await page.getByLabel("Выбрать эмодзи").click();
    await expect(page.getByRole("button", { name: /^Эмодзи / })).toHaveCount(16);
    await page.getByLabel("Эмодзи 💻").click();
    await page.getByText("Применить изменения", { exact: true }).click();
    await expect(page.getByText("Изменения применены")).toBeVisible();

    const markdown = "## Урок\nНовая **тема**";

    await source.fill(markdown);
    await expect(other.getByRole("button", { name: "Открыть курс" })).toBeDisabled();
    await other.getByText("Применить изменения", { exact: true }).click();
    await expect(other.getByText("Не удалось применить изменения")).toBeVisible();
    await expect(
      other.getByText(
        "Скопируйте свои изменения перед загрузкой новых настроек, иначе они будут потеряны.",
      ),
    ).toBeVisible();

    await expect(
      other.getByText(
        "Другой преподаватель изменил настройки курса. Чтобы не перезаписать его правки, мы не применили ваши.",
      ),
    ).toBeVisible();

    const copyDraft = other.getByRole("button", { name: "Скопировать мои изменения" });

    await expect(copyDraft).toBeVisible();
    await copyDraft.click();

    await expect(other.getByText("Изменения скопированы")).toBeVisible();
    expect(await other.evaluate(() => navigator.clipboard.readText())).toContain(markdown);
    await expectMarkdown(source, markdown);

    const reload = other.getByRole("button", { name: "Загрузить новые настройки" });

    await other.route("**/rpc/courses/get", (route) => route.fulfill({ status: 500 }), {
      times: 1,
    });
    await reload.click();
    await expect(other.getByText("Не удалось загрузить новые настройки")).toBeVisible();
    await expectMarkdown(source, markdown);
    await expect(reload).toBeEnabled();

    const retry = other.waitForResponse("**/rpc/courses/saveSettings");

    await other.getByText("Применить изменения", { exact: true }).click();
    expect((await retry).status()).toBe(409);
    await expectMarkdown(source, markdown);

    await reload.click();
    await expectMarkdown(source, "Скрытый текст");

    await expect(other.getByLabel("Выбрать эмодзи")).toContainText("💻");
    await source.fill(markdown);
    await other.getByText("Применить изменения", { exact: true }).click();
    await expect(other.getByText("Изменения применены")).toBeVisible();
    await other.getByRole("tab", { name: "О курсе" }).click();
    await expect(other.locator("main strong")).toHaveText("тема");
  } finally {
    await other.close();
  }
});

test("сохранение настроек блокирует смену статуса и удаление курса", async ({
  page,
  holdRequest,
}) => {
  const id = await fixture("teacher");

  await login(page);
  await page.goto("/courses/" + id + "/settings");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const save = button("Применить изменения");
  const open = button("Открыть курс");
  const remove = button("Удалить курс");

  await expect(open).toBeEnabled();
  const request = await holdRequest("**/rpc/courses/saveSettings");

  try {
    await save.click();
    await request.requested;
    await expect(open).toBeDisabled();
    await expect(remove).toBeDisabled();
  } finally {
    request.release();
  }

  await expect(open).toBeEnabled();
  await expect(remove).toBeEnabled();
});

test.describe("Загрузка настроек после конфликта версий", () => {
  test("запоздалый фоновый ответ не заменяет правку коллеги", async ({ page }) => {
    const id = await fixture("teacher");

    await login(page);
    await page.goto("/courses/" + id + "/settings");

    const name = page.getByRole("textbox", { name: "Название курса", exact: true });
    const save = page.getByRole("button", { name: "Применить изменения" });
    const reload = page.getByRole("button", { name: "Загрузить новые настройки" });

    await name.fill("Мой черновик");

    const { promise: background, resolve: intercept } = Promise.withResolvers<Route>();

    await page.route("**/rpc/courses/get", intercept, { times: 1 });
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
    );

    const route = await background;
    const response = await route.fetch();
    const { pool } = database();

    try {
      expect(response.ok()).toBe(true);
      await pool.query("update courses set name=$1, version=version+1 where id=$2", [
        "Правка коллеги",
        id,
      ]);

      await save.click();
      await expect(reload).toBeVisible();
      await expect(name).toHaveValue("Мой черновик");
      await reload.click();
    } finally {
      await route.fulfill({ response });
      await pool.end();
    }

    await expect(name).toHaveValue("Правка коллеги");
    await expect(reload).toBeHidden();

    await name.fill("Совместная правка");
    await save.click();
    await expect(page.getByText("Изменения применены")).toBeVisible();
  });
});

test("фоновое обновление не меняет исходные настройки и версию для сохранения", async ({
  page,
  holdRequest,
}) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/settings");

  const name = page.getByRole("textbox", { name: "Название курса", exact: true });
  const original = await name.inputValue();
  const description = page.getByRole("textbox", { name: "Описание курса" });
  const { pool } = database();

  async function renameAndRefresh(next: string) {
    await pool.query("update courses set name=$1, version=version+1 where id=$2", [next, id]);
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
    );
    await expect(page.getByRole("heading", { name: next, exact: true })).toBeVisible();
  }

  try {
    await renameAndRefresh("Первая правка коллеги");
    await expect(name).toHaveValue(original);

    await description.fill("Мой черновик");
    await renameAndRefresh("Вторая правка коллеги");
    await expectMarkdown(description, "Мой черновик");
    await page.getByRole("button", { name: "Отмена", exact: true }).click();
    await expectMarkdown(description, "Скрытый текст");
    await expect(name).toHaveValue(original);

    await name.fill("Временное название");
    await name.fill(original);
    await expect(page.getByRole("button", { name: "Открыть курс" })).toBeEnabled();
    await expect(page.getByText("Не удалось применить изменения")).toHaveCount(0);

    await page.getByRole("button", { name: "Применить изменения" }).click();
    await expect(page.getByText("Не удалось применить изменения")).toBeVisible();
    await expect(
      page.getByText(
        "Другой преподаватель изменил настройки курса. Загрузите новые настройки и попробуйте снова.",
      ),
    ).toBeVisible();
    await expect(page.getByText("Скопировать мои изменения")).toHaveCount(0);
    await expect(name).toHaveValue(original);

    const request = await holdRequest("**/rpc/courses/get");

    try {
      await page.getByRole("button", { name: "Загрузить новые настройки" }).click();
      await request.requested;
      await expect(page.getByRole("button", { name: "Открыть курс" })).toBeDisabled();
      await expect(page.getByRole("button", { name: "Удалить курс" })).toBeDisabled();
    } finally {
      request.release();
    }

    await expect(name).toHaveValue("Вторая правка коллеги");
    await expect(page.getByText("Не удалось применить изменения")).toHaveCount(0);
  } finally {
    await pool.end();
  }
});

test("фоновое обновление под диалогом не меняет версию для открытия и удаления курса", async ({
  page,
  browser,
}) => {
  const id = await fixture("teacher");
  const path = "/courses/" + id + "/settings";
  const other = await browser.newPage();

  try {
    await page.clock.install();
    await login(page);
    await page.goto(path);
    await activateMutation(other.context());
    await login(other, "Иван Петров");
    await other.goto(path);

    const dialog = page.getByRole("dialog");
    const name = page.getByRole("textbox", { name: "Название курса", exact: true });
    const original = await name.inputValue();
    const reload = page.getByRole("button", { name: "Загрузить новые настройки" });
    const rename = async (next: string) => {
      await other.getByRole("textbox", { name: "Название курса", exact: true }).fill(next);
      const saved = other.waitForResponse("**/rpc/courses/saveSettings");

      await other.getByRole("button", { name: "Применить изменения" }).click();
      await saved;
      await page.clock.fastForward(3100);
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
      );
      // Фоновый запрос уже обновил заголовок за модалкой.
      await expect(
        page.getByRole("heading", { includeHidden: true }).filter({ hasText: next }),
      ).toHaveText(next);
    };

    await page.getByRole("button", { name: "Открыть курс" }).click();
    await rename(original + " 2");
    await dialog.getByRole("button", { name: "Открыть курс" }).click();

    await expect(dialog).toBeHidden();
    await expect(name).toHaveValue(original);
    await expect(page.getByText("Не удалось открыть курс")).toBeVisible();
    await reload.click();
    await expect(name).toHaveValue(original + " 2");

    await page.getByRole("button", { name: "Удалить курс" }).click();
    await rename(original + " 3");
    await expect(dialog.locator("strong")).toHaveText(original + " 2");
    await dialog.getByRole("textbox").fill(original + " 2");
    await dialog.getByRole("button", { name: "Удалить курс" }).click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(path);
    await expect(
      page.getByText("Название курса изменилось. Проверьте новое название."),
    ).toBeVisible();

    await expect(name).toHaveValue(original + " 2");
    await expect(page.getByText("Не удалось удалить курс")).toBeVisible();
    await reload.click();
    await expect(name).toHaveValue(original + " 3");
  } finally {
    await other.close();
  }
});

test("смена статуса и удаление конфликтуют с параллельным редактированием и открытой модалкой", async ({
  page,
  browser,
}) => {
  const id = await fixture("teacher");
  const path = "/courses/" + id + "/settings";

  await login(page);
  await page.goto(path);
  const other = await browser.newPage();

  try {
    await activateMutation(other.context());
    await login(other, "Иван Петров");
    await other.goto(path);

    // Другой преподаватель начинает править описание, пока владелец открывает курс.
    const otherDescription = other.getByRole("textbox", { name: "Описание курса" });

    await otherDescription.fill("Черновик коллеги");
    await page.getByRole("button", { name: "Открыть курс", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Открыть курс" }).click();
    await expect(page.getByRole("button", { name: "Вернуть в подготовку" })).toBeVisible();

    // Сохранение настроек у коллеги отклоняется, черновик сохраняется до явной загрузки.
    await other.getByRole("button", { name: "Применить изменения", exact: true }).click();
    await expect(other.getByText("Не удалось применить изменения")).toBeVisible();
    await expectMarkdown(otherDescription, "Черновик коллеги");

    await other.getByRole("button", { name: "Загрузить новые настройки" }).click();
    await expectMarkdown(otherDescription, "Скрытый текст");
    await expect(other.getByRole("button", { name: "Вернуть в подготовку" })).toBeVisible();

    // Владелец открывает модалку удаления, в этот момент коллега обновляет описание.
    await page.locator("main").getByRole("button", { name: "Удалить курс" }).click();
    const deleteDialog = page.getByRole("dialog");
    const courseName = await deleteDialog.locator("strong").innerText();

    await otherDescription.fill("Обновлённое описание");
    await other.getByRole("button", { name: "Применить изменения", exact: true }).click();
    await expect(other.getByText("Изменения применены")).toBeVisible();

    // Подтверждение в уже открытой модалке отправляет исходную версию и получает конфликт.
    await deleteDialog.getByRole("textbox").fill(courseName);
    await deleteDialog.getByRole("button", { name: "Удалить курс" }).click();
    await expect(page.getByText("Не удалось удалить курс")).toBeVisible();
    await expect(page).toHaveURL(path);
    await expect(page.getByText("Скопировать мои изменения")).toHaveCount(0);

    await page.getByRole("textbox", { name: "Описание курса" }).fill("Мой черновик");
    await page.getByRole("button", { name: "Вернуть в подготовку" }).click();
    await expect(page.getByText("Не удалось вернуть курс в подготовку")).toBeVisible();
    await expect(page.getByText("Загрузите новые настройки и попробуйте снова.")).toBeVisible();

    await expect(page.getByRole("button", { name: "Скопировать мои изменения" })).toBeVisible();
    await page.getByRole("button", { name: "Загрузить новые настройки" }).click();
    await expectMarkdown(
      page.getByRole("textbox", { name: "Описание курса" }),
      "Обновлённое описание",
    );
  } finally {
    await other.close();
  }
});

test("вкладки и фильтр подгруппы используют свежие данные курса и состава без повторных запросов", async ({
  page,
}) => {
  const id = await fixture();
  const requests: string[] = [];

  await login(page);
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());

    if (pathname === "/rpc/courses/get" || pathname === "/rpc/courses/roster") {
      requests.push(pathname);
    }
  });

  await page.goto(`/courses/${id}/students`);
  const group = page.getByRole("button", { name: "Подгруппа 1", exact: true });

  await group.click();
  await expect(group).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Преподаватели" }).click();
  await expect(page.getByRole("heading", { name: "Преподаватели" })).toBeVisible();
  await page.getByRole("tab", { name: "Студенты" }).click();
  await expect(group).toHaveAttribute("aria-pressed", "false");

  expect(requests).toEqual(["/rpc/courses/get", "/rpc/courses/roster"]);
});

test.describe("Прямые ссылки на разделы курса", () => {
  test("гость попадает на страницу входа", async ({ page }) => {
    const id = await fixture();

    await page.goto(`/courses/${id}/students`);

    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("button", { name: "Анна Иванова" })).toBeVisible();
  });

  test("владелец открывает каждый раздел с активной вкладкой", async ({ page }) => {
    const id = await fixture();
    const base = `/courses/${id}`;

    await login(page);

    for (const [section, name, content] of [
      ["", "О курсе", page.getByText("Скрытый текст")],
      ["/students", "Студенты", page.getByRole("button", { name: "Подгруппа 1", exact: true })],
      ["/teachers", "Преподаватели", page.getByRole("heading", { name: "Преподаватели" })],
      ["/settings", "Настройки", page.getByRole("heading", { name: "Состояние курса" })],
    ] as const) {
      await page.goto(base + section);

      await expect(content).toBeVisible();
      await expect(page).toHaveURL(base + section);
      await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    }
  });
});

test("разделы курса совпадают во вкладках и боковом меню", async ({ page }) => {
  const id = await fixture();
  const base = "/courses/" + id;

  await login(page);
  await page.goto(base);

  for (const [name, section] of [
    ["Студенты", "students"],
    ["Преподаватели", "teachers"],
    ["Настройки", "settings"],
  ]) {
    const path = base + "/" + section;
    const tab = page.getByRole("tab", { name, exact: true });

    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    await tab.click();
    await expect(page).toHaveURL(path);
    await expect(tab).toHaveAttribute("aria-selected", "true");
  }

  await page.getByRole("tab", { name: "Студенты" }).click();
  await page.getByRole("button", { name: "Подгруппа 1", exact: true }).click();
  await expect(page).toHaveURL(/students\?groupId=\d+$/);

  await page.getByRole("tab", { name: "Преподаватели" }).click();
  await expect(page).toHaveURL(base + "/teachers");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Подгруппа 1", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("tab", { name: "О курсе" }).click();
  await expect(page).toHaveURL(base);
  await expect(page.getByText("Скрытый текст")).toBeVisible();

  await page.goto(base + "/unknown");
  await expect(page.getByText("Страница не найдена")).toBeVisible();
});

test("студент не видит черновик и разделы управления по прямому URL", async ({ page }) => {
  const id = await fixture();

  await login(page, "Иван Петров");
  await page.goto("/courses/" + id);
  await expect(page.getByText("Курс готовится")).toBeVisible();

  await expect(page.getByText("Скрытый текст")).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(1);

  const rosterRequests: string[] = [];

  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/rpc/courses/roster") {
      rosterRequests.push(request.url());
    }
  });

  for (const [label, section] of [
    ["Студенты", "students"],
    ["Преподаватели", "teachers"],
    ["Настройки", "settings"],
  ]) {
    await expect(page.getByRole("link", { name: label })).toHaveCount(0);
    await page.goto("/courses/" + id + "/" + section);
    await expect(page.getByText("Нет доступа")).toBeVisible();
  }

  expect(rosterRequests).toHaveLength(0);
});

test("удаление преподавателя и курса с повторным подтверждением", async ({ page }) => {
  const id = await fixture("teacher");

  await login(page);
  const path = "/courses/" + id;

  await page.goto(path + "/teachers");
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: /Удалить преподавателя:/ }).click();
  await expect(dialog).toContainText("ivan@example.test");
  await expect(dialog.getByRole("button", { name: "Отмена" })).toBeFocused();

  const removeTeacher = dialog.getByRole("button", { name: "Удалить преподавателя" });

  await expectRemovalCountdown(removeTeacher, "Удалить преподавателя");
  await removeTeacher.click();
  await expect(page.getByText("ivan@example.test")).toHaveCount(0);
  await page.getByRole("tab", { name: "Настройки" }).click();
  const open = page.locator("main").getByRole("button", { name: "Удалить курс" });

  await open.click();
  const name = await dialog.locator("strong").innerText();
  const field = dialog.getByRole("textbox");
  const confirm = dialog.getByRole("button", { name: "Удалить курс" });

  await expect(field).toBeFocused();
  await field.fill(name);
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("button", { name: "Отмена" }).click();

  await open.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await field.fill(name.toUpperCase());
  await expect(confirm).toBeDisabled();

  await expect(confirm).toBeEnabled();
  await field.fill(name.replace(" ", "  "));
  await expect(confirm).toBeDisabled();

  const paddedName = `  ${name.toUpperCase()}  `;

  await field.fill(paddedName);
  await expect(field).toHaveValue(paddedName);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page).toHaveURL("/");

  await expect(page.getByText(name)).toHaveCount(0);
  await page.goto(path);
  await expect(page.getByText("Страница не найдена")).toBeVisible();
});

test("валидация редактора, выбор эмодзи и безопасный GFM", async ({ page }) => {
  await login(page);
  await page.goto("/courses/new");
  const title = page.getByLabel("Название курса");
  const text = page.getByRole("textbox", { name: "Описание курса" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  await title.fill("   ");
  await text.fill(" \n ");
  await button("Создать курс").click();
  await expect(page.getByText("Заполните поле")).toHaveCount(2);

  await title.fill("🔥".repeat(121));
  await expect(page.getByText("Не более 120 символов")).toBeVisible();
  await title.fill("🔥".repeat(120));
  await expect(page.getByText("120 / 120")).toBeVisible();

  await text.fill("x".repeat(4000));
  await button("Вставить эмодзи").click();
  await expect(page.getByLabel("Поиск эмодзи")).toHaveCount(0);
  await expect(button("Эмодзи 📚")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.getByText("Не более 4000 символов")).toBeVisible();
  await expect(text).toHaveAccessibleDescription("Не более 4000 символов");

  await text.press("Control+z");
  await expect(page.getByText("4000 / 4000")).toBeVisible();
  await expect(page.getByText("Не более 4000 символов")).toHaveCount(0);
  await expect(text).toHaveAttribute("aria-invalid", "false");
  await text.press("Control+y");
  await expectMarkdown(text, "x".repeat(4000) + "📚");

  for (const [label, expected] of [
    ["Курсив", "*Раз*"],
    ["Заголовок", "## Раз"],
    ["Маркированный список", "- Раз"],
    ["Нумерованный список", "1. Раз"],
  ]) {
    await text.fill("Раз");
    await text.press("Control+a");
    await button(label).click();
    await expectMarkdown(text, expected);
  }

  await text.fill("Строка");
  await text.press("ArrowLeft");
  await button("Заголовок").click();
  await expectMarkdown(text, "## Строка");

  const source = "| A | B |\n|---|---|\n| 1 | 2 |\n\n<img src=x onerror=alert(1)>\n\n![фото](x)";

  await text.fill(source);
  await page.getByRole("tab", { name: "Предпросмотр" }).click();
  await expect(page.getByRole("cell", { name: "2" })).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);

  await page.getByRole("tab", { name: "Редактирование" }).click();
  await expectMarkdown(text, source);
  const warning = page.waitForEvent("dialog");
  const click = button("Отмена").click();

  await (await warning).dismiss();
  await click;
  await expectMarkdown(text, source);
});

test("в коротком списке панель действий прижата к низу окна", async ({ page }) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/students");
  const row = page.getByRole("row").last();

  await row.getByRole("checkbox").check();

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 950 });
    const panel = (await page.locator(".course-bulk").boundingBox())!;
    const student = (await row.boundingBox())!;

    expect(Math.abs(950 - panel.y - panel.height - 16)).toBeLessThanOrEqual(1);
    expect(student.y + student.height).toBeLessThan(panel.y);
  }
});

test("панель действий остаётся видимой и не оставляет пустоты после таблицы", async ({ page }) => {
  const id = await fixture();
  const { pool } = database();
  const prefix = crypto.randomUUID();

  try {
    await pool.query(
      `with students as (
        insert into users(full_name,email,created_at,updated_at)
        select 'Студент ' || n, $2 || n || '@example.test', now(), now() from generate_series(1,60) n
        returning id
      )
      insert into memberships(course_id,user_id,role,group_id)
      select $1, students.id, 'student', g.id from students cross join student_groups g where g.course_id=$1`,
      [id, prefix],
    );

    await login(page);
    await page.goto("/courses/" + id + "/students");
    const rows = page.locator("tbody .course-student-row");
    const last = page.locator('.course-student-row[data-index="60"]');
    const panel = page.locator(".course-bulk");
    const root = page.locator(".mm-root");

    const position = () => root.evaluate((el) => [el.scrollTop, el.scrollHeight]);

    const waitForMeasurements = async () => {
      let previous: number[] = [];

      await expect
        .poll(async () => {
          const current = await rows.evaluateAll((elements) => [
            elements.length,
            elements[0].getBoundingClientRect().top,
            elements[elements.length - 1].getBoundingClientRect().bottom,
          ]);
          const stable = current.every((value, i) => previous[i] === value);

          previous = current;

          return stable;
        })
        .toBe(true);
    };

    // Меняем высоту блока над таблицей, оставляя размер окна прежним.
    const groups = page.locator(".course-students > :first-child");
    const first = page.locator('.course-student-row[data-index="0"]');

    await expect(first).toBeVisible();
    await waitForMeasurements();
    await groups.evaluate((el) => (el.style.paddingBottom = "1800px"));
    await waitForMeasurements();
    await expect(page.locator('.course-student-row[data-index="10"]')).toHaveCount(0);

    await page.locator("tbody").evaluate((el) => el.scrollIntoView());
    await waitForMeasurements();

    await groups.evaluate((el) => (el.style.paddingBottom = "1850px"));
    await waitForMeasurements();
    await expect(first).toBeInViewport();

    await groups.evaluate((el) => el.style.removeProperty("padding-bottom"));
    await root.evaluate((el) => el.scrollTo(0, 0));

    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(rows.first()).toBeVisible();
      await expect(last).toHaveCount(0);
      await waitForMeasurements();

      await root.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(last).toBeInViewport();
      // После первого замера ResizeObserver виртуализатор меняет набор строк.
      await last.getByRole("checkbox").check({ trial: true });
      await waitForMeasurements();

      const before = await position();
      const row = (await last.boundingBox())!;

      await last.getByRole("checkbox").check();
      await expect(panel).toBeVisible();
      expect(await position()).toEqual(before);
      expect((await last.boundingBox())!.y).toBe(row.y);

      const actions = (await panel.boundingBox())!;
      const gap = actions.y - row.y - row.height;
      const bottom = page.viewportSize()!.height - actions.y - actions.height;

      expect(Math.abs(bottom - 16)).toBeLessThanOrEqual(1);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(40);

      await page.getByRole("button", { name: "Сбросить" }).click();
      await expect(panel).toBeHidden();
      await expect(page.getByRole("button", { name: "Сбросить" })).toHaveCount(0);
      expect(await position()).toEqual(before);
      expect((await last.boundingBox())!.y).toBe(row.y);

      await root.evaluate((el) => el.scrollTo(0, 0));
      await expect(last).not.toBeInViewport();
      const all = page.getByRole("checkbox", { name: "Выбрать всех в списке" });

      await all.check();
      await expect(panel).toContainText("Выбрано: 61");
      await expect(panel).toBeInViewport({ ratio: 1 });
      await all.uncheck();
    }
  } finally {
    await pool.query("delete from memberships where course_id=$1", [id]);
    await pool.query("delete from users where email like $1", [prefix + "%"]);
    await pool.end();
  }
});

test("панель действий и уведомление доступны на узком экране", async ({ page }) => {
  const id = await fixture();

  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/courses/" + id + "/students");
  const row = page.getByRole("row").last();

  await row.getByRole("checkbox").check();

  await page.getByRole("button", { name: "Добавить подгруппу" }).click();
  const notice = page.locator('[data-position="top-right"]').getByText("Подгруппа создана");

  await expect(notice).toBeVisible();
  const bounds = await notice.boundingBox();
  const actions = await page.getByText("Выбрано: 1").boundingBox();

  expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThan(actions?.y ?? 0);

  await expect(page.getByRole("button", { name: "Сбросить" })).toBeInViewport();
  await expect(notice).toBeHidden({ timeout: 6000 });
  await page.getByRole("button", { name: "Подгруппа 1", exact: true }).click();
  await expect(row.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByText("Выбрано: 1")).toHaveCount(0);
});

test("прокрутка длинной страницы оставляет аккаунт на месте", async ({ page }) => {
  await login(page);
  const id = await fixture();

  await page.setViewportSize({ width: 1220, height: 540 });
  await page.goto("/courses/" + id + "/settings");
  const account = page.getByRole("button", { name: /Меню аккаунта/ });

  await expect(page.getByText("Заданий пока нет")).toBeAttached();
  const { y: beforeY, ...before } = (await account.boundingBox())!;

  const remove = page.getByRole("button", { name: "Удалить курс" });

  await expect(remove).not.toBeInViewport();
  await remove.scrollIntoViewIfNeeded();
  await expect(remove).toBeInViewport();
  await expect(account).toBeInViewport();

  const { y: afterY, ...after } = (await account.boundingBox())!;

  expect(after).toEqual(before);
  // При прокрутке браузер может округлить вертикальную позицию до долей пикселя.
  expect(Math.abs(afterY - beforeY)).toBeLessThanOrEqual(0.5);
});

test("после сохранения остаются вкладка и история редактора, отмена заменяет текст и очищает историю", async ({
  page,
}) => {
  const id = await fixture();

  await login(page);
  await page.goto("/courses/" + id + "/settings");
  const field = page.getByRole("textbox", { name: "Описание курса" });
  const preview = page.getByRole("tab", { name: "Предпросмотр" });

  await field.press("Control+a");
  await page.getByRole("button", { name: "Жирный" }).click();
  await preview.click();
  await page.getByRole("button", { name: "Применить изменения" }).click();
  await expect(page.getByText("Изменения применены")).toBeVisible();
  await expect(preview).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Редактирование" }).click();
  await field.press("Control+z");
  await expectMarkdown(field, "Скрытый текст");
  await expectSelection(field, "Скрытый текст");
  await field.press("Control+y");
  await expectMarkdown(field, "**Скрытый текст**");

  await field.fill("Первый вариант");
  await field.fill("Второй вариант");
  await page.getByRole("button", { name: "Отмена" }).click();
  await field.press("Control+z");
  await expectMarkdown(field, "**Скрытый текст**");
});

test("редактор следует теме сайта без сброса текста, выделения и истории", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await login(page);
  await page.goto("/courses/new");
  const field = page.getByRole("textbox", { name: "Описание курса" });

  await field.fill("История редактирования");
  await field.press("Control+a");
  await page.getByRole("button", { name: "Жирный" }).click();
  await field.press("Control+a");

  async function chooseTheme(name: string) {
    await page.getByRole("button", { name: "Тема оформления" }).click();
    await page.getByRole("menuitem", { name }).click();
  }

  async function checkTheme(scheme: string) {
    await expect(page.locator("html")).toHaveAttribute("data-mantine-color-scheme", scheme);
    const color = await page.locator("main").evaluate((main) => getComputedStyle(main).color);

    await expect(field).toHaveCSS("color-scheme", scheme);
    await expect(field).toHaveCSS("color", color);
    await expect(field).toHaveCSS("caret-color", color);
    await expect(field).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await field.focus();
    await expectSelection(field, "**История редактирования**");

    const selection = await field.evaluate(
      (node) => getComputedStyle(node.firstElementChild!, "::selection").backgroundColor,
    );

    return { color, selection };
  }

  await chooseTheme("Тёмная");
  const dark = await checkTheme("dark");

  await chooseTheme("Светлая");
  const light = await checkTheme("light");

  expect(light.color).not.toEqual(dark.color);
  expect(light.selection).not.toEqual(dark.selection);
  await chooseTheme("Системная");
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await checkTheme("dark")).toEqual(dark);

  await field.press("Control+z");
  await expectMarkdown(field, "История редактирования");
  await expectSelection(field, "История редактирования");
});

test("конфликт переименования после фонового обновления в двух сессиях", async ({
  page,
  browser,
}) => {
  const id = await fixture("teacher");
  const path = "/courses/" + id + "/students";
  const other = await browser.newPage();

  try {
    await activateMutation(other.context());
    await login(page);
    await login(other, "Иван Петров");

    for (const tab of [page, other]) {
      await tab.goto(path);
      await tab.getByRole("button", { name: "Переименовать Подгруппа 1" }).click();
      await tab.getByLabel("Название подгруппы").fill(tab === page ? "Черновик" : "Практика");
    }

    await other.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(other.getByText("Подгруппа переименована")).toBeVisible();
    await refreshRosterOnFocus(page);
    await expect(page.getByRole("button", { name: "Переименовать Практика" })).toBeVisible();
    await expect(page.getByLabel("Название подгруппы")).toHaveValue("Черновик");

    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByText(/Состав курса изменился/)).toBeVisible();

    await other.getByRole("button", { name: "Переименовать Практика" }).click();
    await other.getByLabel("Название подгруппы").fill("Лекции");
    await other.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(other.getByRole("button", { name: "Переименовать Лекции" })).toBeVisible();

    await page.getByRole("button", { name: "Обновить состав" }).click();
    await expect(page.getByText(/Состав курса изменился/)).toBeHidden();
    await page.getByRole("button", { name: "Переименовать Лекции" }).click();
    await expect(page.getByLabel("Название подгруппы")).toHaveValue("Лекции");

    await page.getByLabel("Название подгруппы").fill("Семинар");
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByRole("button", { name: "Переименовать Семинар" })).toBeVisible();
  } finally {
    await other.close();
  }
});
