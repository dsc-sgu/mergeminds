import { expect, test } from "../helpers/network";

test("редактор без расширений не требует счётчика и поддерживает предпросмотр", async ({
  page,
}) => {
  await page.goto("/markdown/?plain");
  const field = page.getByRole("textbox", { name: "Текст" });

  await expect(field).toBeVisible();
  await expect(field).not.toHaveAttribute("required", "");
  await expect(page.getByText(/\d+ \/ \d+/)).toHaveCount(0);
  await field.fill("**Привет** <script>bad()</script> ![alt](image.png)");
  await page.getByRole("tab", { name: "Предпросмотр" }).click();

  await expect(page.locator("strong")).toHaveText("Привет");
  await expect(page.getByRole("img")).toHaveCount(0);
  await expect(page.getByRole("tabpanel").locator("script")).toHaveCount(0);
  await expect(page.getByRole("tabpanel")).not.toContainText("<script>");
});

test("кнопка расширения вставляет буквальный текст и восстанавливает выделение при отмене", async ({
  page,
}) => {
  await page.goto("/markdown/");
  const field = page.getByRole("textbox", { name: "Комментарий" });
  const insert = page.getByRole("button", { name: "Вставить звёздочки" });

  await field.selectText();
  await insert.click();
  await expect(field).toHaveValue("**");
  await expect(field).toBeFocused();

  await field.press("Control+z");
  await expect(field).toHaveValue("ab");
  await expect(field).toHaveJSProperty("selectionStart", 0);
  await expect(field).toHaveJSProperty("selectionEnd", 2);

  await field.press("Control+Shift+z");
  await expect(field).toHaveValue("**");
  await field.selectText();
  await insert.click();
  await expect(field).toHaveJSProperty("selectionStart", 2);

  await field.press("Control+z");
  await expect(field).toHaveValue("ab");
});

test("пикер использует переданный набор и вставляет эмодзи в позицию курсора", async ({ page }) => {
  await page.goto("/markdown/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = page.getByRole("textbox", { name: "Комментарий" });

  await expect(button("Значок")).toHaveText("🌙");
  await button("Значок").click();
  await expect(page.getByRole("button", { name: /^Эмодзи / })).toHaveCount(2);
  await button("Эмодзи ☀️").click();
  await expect(button("Значок")).toHaveText("☀️");
  await expect(button("Эмодзи ☀️")).toBeHidden();

  await expect(field).toHaveAttribute("required", "");
  await field.press("Home");
  await field.press("ArrowRight");
  await button("Вставить символ").click();
  await button("Эмодзи 🌙").click();

  await expect(field).toBeFocused();
  await expect(field).toHaveValue("a🌙b");
  await expect(field).toHaveJSProperty("selectionStart", 3);
  await expect(page.getByText("3 / 10")).toBeVisible();

  await field.press("Control+z");
  await expect(field).toHaveValue("ab");
  await field.fill("!");
  await expect(field).toHaveAccessibleDescription("Ошибка");
  await expect(field).toHaveAttribute("aria-invalid", "true");
});
