import { expectMarkdown, expectSelection } from "../helpers/markdown";
import { expect, test } from "../helpers/network";

test("редактор без расширений не требует счётчика и поддерживает предпросмотр", async ({
  page,
}) => {
  await page.goto("/markdown/?plain");
  const field = page.getByRole("textbox", { name: "Текст" });

  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute("aria-required", "false");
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

  await field.press("Control+a");
  await insert.click();
  await expectMarkdown(field, "**");
  await expect(field).toBeFocused();

  await field.press("Control+z");
  await expectMarkdown(field, "ab");
  await expectSelection(field, "ab");

  await field.press("Control+Shift+z");
  await expectMarkdown(field, "**");
  await field.press("Control+a");
  await insert.click();
  await expect.poll(() => field.evaluate(() => window.getSelection()?.anchorOffset)).toBe(2);

  await field.press("Control+z");
  await expectMarkdown(field, "ab");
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

  await expect(field).toHaveAttribute("aria-required", "true");
  await field.press("Home");
  await field.press("ArrowRight");
  await button("Вставить символ").click();
  await button("Эмодзи 🌙").click();

  await expect(field).toBeFocused();
  await expectMarkdown(field, "a🌙b");
  await expect.poll(() => field.evaluate(() => window.getSelection()?.anchorOffset)).toBe(3);
  await expect(page.getByText("3 / 10")).toBeVisible();

  await field.press("Control+z");
  await expectMarkdown(field, "ab");
  await field.fill("!");
  await expect(field).toHaveAccessibleDescription("Ошибка");
  await expect(field).toHaveAttribute("aria-invalid", "true");
});

test("горячие клавиши редактора используют физические клавиши в русской раскладке", async ({
  page,
}) => {
  await page.goto("/markdown/?plain");
  const field = page.getByRole("textbox", { name: "Текст" });

  await field.press("End");
  await page.keyboard.insertText("текст");
  await expectMarkdown(field, "abтекст");

  await field.dispatchEvent("keydown", { code: "KeyZ", key: "я", ctrlKey: true });
  await expectMarkdown(field, "ab");
  await field.dispatchEvent("keydown", { code: "KeyY", key: "н", ctrlKey: true });
  await expectMarkdown(field, "abтекст");
});

test("пикер подстраивается под набор и переносит девятый эмодзи на новую строку", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/markdown/");
  const picker = page.getByRole("dialog", { name: "Вставить символ" });
  const first = picker.getByRole("button", { name: "Эмодзи 🌙" });

  await page.getByRole("button", { name: "Значок" }).click();
  await expect(page.getByRole("dialog", { name: "Значок" })).toHaveCSS("width", "86px");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Вставить символ" }).click();
  await expect(picker).toHaveCSS("width", "302px");
  await expect(picker).toHaveCSS("height", "86px");
  await expect(picker).toBeInViewport({ ratio: 1 });

  await expect(first).toHaveCSS("width", "32px");
  await expect(first).toHaveCSS("height", "32px");
  await expect(first).toHaveCSS("font-size", "22px");
});
