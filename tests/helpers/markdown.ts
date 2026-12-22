import { expect, type Locator } from "@playwright/test";

export async function expectMarkdown(field: Locator, text: string) {
  await expect
    .poll(() =>
      field.evaluate((node) => Array.from(node.children, (line) => line.textContent).join("\n")),
    )
    .toBe(text);
}

export async function expectSelection(field: Locator, text: string) {
  await expect
    .poll(() =>
      field.evaluate((node) => {
        const selection = window.getSelection();

        return node.contains(selection?.anchorNode ?? null) ? selection?.toString() : null;
      }),
    )
    .toBe(text);
}
