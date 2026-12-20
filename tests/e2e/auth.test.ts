import { expect, test } from "../helpers/network";

test("вход и выход защищают страницу", async ({ page, holdRequest }) => {
  const errors: string[] = [];

  page.on("pageerror", (error) => errors.push(error.message));
  const anonymousDocument = await page.request.get("/");
  const anonymousHtml = await anonymousDocument.text();

  expect(anonymousDocument.status()).toBe(200);
  expect(anonymousHtml).not.toMatch(/Анна Иванова|anna@example\.test/);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  const login = await holdRequest("**/rpc/auth/login");

  await page.getByRole("button", { name: "Анна Иванова" }).click();
  await login.requested;

  await expect(page.getByRole("button", { name: "Анна Иванова" })).toBeDisabled();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.context().cookies()).some((cookie) => cookie.name === "session")).toBe(false);

  login.release();
  await expect(page.getByText("anna@example.test")).toBeVisible();

  const authenticatedDocument = await page.request.get("/");
  const authenticatedHtml = await authenticatedDocument.text();

  expect(authenticatedDocument.status()).toBe(200);
  expect(authenticatedHtml).not.toMatch(/Анна Иванова|anna@example\.test/);
  // В dev Start заново генерирует служебные метаданные на каждый запрос.
  if (process.env.PLAYWRIGHT_PRODUCTION === "true") {
    expect(authenticatedHtml).toBe(anonymousHtml);
  }

  const session = (await page.context().cookies()).find((cookie) => cookie.name === "session");

  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });

  await page.getByRole("button", { name: "Тема оформления" }).click();
  await page.getByRole("menuitem", { name: "Тёмная" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mantine-color-scheme", "dark");
  await expect(page.getByText("anna@example.test")).toBeVisible();

  const logout = await holdRequest("**/rpc/auth/logout");

  await page.getByRole("button", { name: "Меню аккаунта: Анна Иванова" }).click();
  await page.getByRole("menuitem", { name: "Выйти", exact: true }).click();
  await logout.requested;
  await page.getByRole("button", { name: "Меню аккаунта: Анна Иванова" }).click();

  await expect(page.getByRole("menuitem", { name: "Выйти", exact: true })).toBeDisabled();
  await expect(page).toHaveURL(/\/$/);
  expect((await page.context().cookies()).some((cookie) => cookie.name === "session")).toBe(true);

  logout.release();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.context().cookies()).some((cookie) => cookie.name === "session")).toBe(false);
  expect(errors).toEqual([]);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("прямой вложенный URL и обновление показывают клиентскую 404", async ({ page }) => {
  const response = await page.goto("/missing/nested/page");

  expect(response?.status()).toBe(process.env.PLAYWRIGHT_PRODUCTION === "true" ? 200 : 404);
  if (process.env.PLAYWRIGHT_PRODUCTION === "true") {
    expect(await response?.text()).not.toContain("Страница не найдена");
  }

  await expect(page.getByText("Страница не найдена")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Страница не найдена")).toBeVisible();
});

test("выход со всех устройств закрывает защищённую страницу в обоих браузерах", async ({
  browser,
  page,
}) => {
  const other = await browser.newContext();

  try {
    const second = await other.newPage();

    for (const device of [page, second]) {
      await device.goto("/login");
      await device.getByRole("button", { name: "Анна Иванова" }).click();

      await expect(device.getByText("anna@example.test")).toBeVisible();
    }

    await page.getByRole("button", { name: "Меню аккаунта: Анна Иванова" }).click();
    await page.getByRole("menuitem", { name: "Выйти со всех устройств" }).click();

    await expect(page).toHaveURL(/\/login$/);

    await second.reload();

    await expect(second).toHaveURL(/\/login$/);
  } finally {
    await other.close();
  }
});
