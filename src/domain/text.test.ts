import { describe, expect, it } from "vitest";
import { requiredText, requiredTrimmedText } from "./text.shared.ts";

describe("обязательный текст", () => {
  it.each(["", "  \t\n"])("отклоняет пустое значение %j", (value) => {
    expect(() => requiredText(10).parse(value)).toThrow("Заполните поле");
  });

  it("отклоняет нулевой символ внутри текста", () => {
    expect(() => requiredText(10).parse("а\0б")).toThrow("Недопустимый символ");
  });

  it("считает длину по кодовым точкам Unicode", () => {
    const schema = requiredText(2);

    expect(schema.parse("📚я")).toBe("📚я");
    expect(() => schema.parse("📚я!")).toThrow("Не более 2 символов");
  });

  it("сохраняет отступы и переносы строк и учитывает их в длине", () => {
    const text = "    код\n";

    expect(requiredText(8).parse(text)).toBe(text);
    expect(() => requiredText(7).parse(text)).toThrow("Не более 7 символов");
  });

  it("обрезает крайние пробелы до проверки длины у requiredTrimmedText", () => {
    expect(requiredTrimmedText(4).parse("  а  б\n")).toBe("а  б");
  });
});
