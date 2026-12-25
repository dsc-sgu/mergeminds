import type { Page } from "@playwright/test";
import { activateMutation, expect, test } from "../tests/helpers/network.ts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import type { coursesContract } from "../src/presentation/courses/contract.shared.ts";
import { GENERATE_PATH } from "./protocol.ts";

function client(page: Page) {
  const link = new RPCLink({
    url: "http://127.0.0.1:4317/rpc",
    fetch: async (request) => {
      const response = await page.request.fetch(request.url, {
        method: request.method,
        headers: Object.fromEntries(request.headers),
        data: await request.text(),
      });

      return new Response(Uint8Array.from(await response.body()), {
        status: response.status(),
        headers: response.headers(),
      });
    },
  });

  return createORPCClient<ContractRouterClient<typeof coursesContract>>(link, {
    path: ["courses"],
  });
}

test("конкурентные изменения, обновление состава и ошибка RPC", async ({
  page,
  browser,
  baseURL,
}) => {
  page.on("pageerror", (error) => console.error(error));
  page.on("console", (message) => {
    if (message.type() === "error" || message.text().includes("reload")) {
      console.error(message.text());
    }
  });

  const origin = baseURL!;
  const token = process.env.MM_DEVTOOLS_TOKEN!;
  const headers = { Origin: origin, "x-mm-devtools-token": token };
  const button = (label: string) => page.getByRole("button", { name: label, exact: true });
  const rpc = client(page);

  await page.goto("/login");
  await button("Анна Иванова").click();
  await expect(page.getByRole("heading", { name: "Мои курсы" })).toBeVisible();

  const course = await rpc.create({
    name: "DevTools E2E",
    description: "Изолированная проверка",
    emoji: "📚",
  });
  const roster = await rpc.roster(course);
  const group = roster.groups[0];
  const generator = generationPath(course, group.id);

  expect((await page.request.post(generator, { headers: { Origin: origin } })).status()).toBe(403);
  expect(
    (
      await page.request.post(generator, {
        headers: { ...headers, Origin: "http://localhost:4317" },
      })
    ).status(),
  ).toBe(403);

  const outsider = await browser.newContext();

  try {
    expect((await outsider.request.post(origin + generator, { headers })).status()).toBe(401);
    const other = await outsider.newPage();

    await activateMutation(other.context());
    await other.goto(origin + "/login");
    await other.getByRole("button", { name: "Иван Петров" }).click();
    await expect(other.getByRole("heading", { name: "Мои курсы" })).toBeVisible();
    expect((await outsider.request.post(origin + generator, { headers })).status()).toBe(403);
  } finally {
    await outsider.close();
  }

  expect(
    (await page.request.post(generator.replace("amount=2", "amount=501"), { headers })).status(),
  ).toBe(400);
  expect(
    (
      await page.request.post(generator.replace(`groupId=${group.id}`, "groupId=9999"), { headers })
    ).status(),
  ).toBe(409);

  await page.goto(`/courses/${course}/students`);
  await expect(page.locator("main").getByText("Студентов пока нет")).toBeVisible();
  await button("DevTools").click();
  const panel = page.getByRole("dialog");
  const tool = (label: string) => panel.getByRole("button", { name: label, exact: true });
  const choose = async (label: string, option: string | RegExp) => {
    await panel.getByLabel(label, { exact: true }).click();
    await page.getByRole("option", { name: option }).first().click();
  };

  await choose("Целевая подгруппа", group.name);
  await panel.getByLabel("Количество").fill("2");
  await panel.getByLabel("Ключ DevTools").fill(token);

  await tool("Добавить в целевую подгруппу").click();
  await expect(panel.getByText("Готово")).toBeVisible();
  const main = page.locator("main");
  const student = main.getByRole("row").filter({ hasText: "@devtools.invalid" });

  await expect(student).toHaveCount(0);

  const rosterRequests: string[] = [];

  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/rpc/courses/roster") {
      rosterRequests.push(request.postData() ?? "");
    }
  });
  await tool("Обновить состав курса").click();
  await expect(student).toHaveCount(2);
  await expect(panel.getByText("Готово")).toBeVisible();
  expect(rosterRequests).toHaveLength(1);

  await panel.getByRole("tab", { name: "Подгруппы" }).click();
  await tool("Создать подгруппу").click();
  await choose("Подгруппа", "Подгруппа 2");
  await panel.getByLabel("Новое название").fill("Для эксперимента");

  await tool("Переименовать").click();
  await expect(panel.getByText("Готово")).toBeVisible();
  await expect(main.getByRole("button", { name: "Для эксперимента" })).toHaveCount(0);
  await tool("Обновить состав курса").click();
  await expect(main.getByRole("button", { name: "Для эксперимента", exact: true })).toBeVisible();

  await panel.getByRole("tab", { name: "Сеть" }).click();
  await panel.getByLabel("Ответить ошибкой HTTP 500").check();

  await tool("Применить").click();
  await page.keyboard.press("Escape");
  await student.first().click();
  await expect(student.first().getByRole("checkbox")).toBeChecked();

  await main.getByPlaceholder("Подгруппа").click();
  await page.getByRole("option", { name: "Для эксперимента" }).click();
  const move = main.getByRole("button", { name: "Перевести", exact: true });

  await move.click();
  await expect(move).toBeDisabled();
  await expect(student.first().getByRole("checkbox")).toBeChecked();
  await expect(page.getByText("Не удалось сохранить изменения")).toBeVisible();
  // PR #56 очищает выделение при завершении операции, в том числе при HTTP 500.
  await expect(student.first().getByRole("checkbox")).not.toBeChecked();
  await student.first().click();

  await button("DevTools").click();
  const firstRow = await student.first().innerText();
  const selected = (await rpc.roster(course)).students.find(({ email }) =>
    firstRow.includes(email),
  );

  expect(selected).toBeDefined();
  await choose("Студент", new RegExp(selected!.email));
  await choose("Целевая подгруппа", "Для эксперимента");

  await tool("Перевести").click();
  await expect(panel.getByText("Готово")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(student.first().getByRole("checkbox")).toBeChecked();

  await button("DevTools").click();
  await tool("Обновить состав курса").click();
  await expect(main.getByText("Выбрано: 1")).toHaveCount(0);
  await choose(
    "Студент",
    new RegExp(
      (await rpc.roster(course)).students.find((item) => item.groupId !== group.id)!.email,
    ),
  );
  await tool("Исключить").click();
  await expect(panel.getByText("Готово")).toBeVisible();

  await panel.getByRole("tab", { name: "Подгруппы" }).click();
  await choose("Подгруппа", "Для эксперимента");
  await tool("Удалить подгруппу").click();
  await expect(panel.getByText("Готово")).toBeVisible();
  expect((await rpc.roster(course)).groups).toEqual([group]);
});

function generationPath(course: bigint, group: bigint) {
  return `${GENERATE_PATH}?courseId=${course}&groupId=${group}&amount=2`;
}
