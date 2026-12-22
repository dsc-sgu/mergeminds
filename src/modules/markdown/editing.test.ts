import { expect, it } from "vitest";
import { createHistory, format, insertText } from "./editing.shared.ts";

const selection = { value: "aBCd", start: 1, end: 3 };

it.each(["**", "🎨", "x\ny", ""])("заменяет выделение буквальным текстом %j", (text) => {
  const caret = 1 + text.length;

  expect(insertText(selection, text)).toEqual({
    value: "a" + text + "d",
    start: caret,
    end: caret,
  });
});

it.each(["*", "**"])("оборачивает выделение в %s и оставляет курсор внутри", (marker) => {
  const caret = 3 + marker.length;

  expect(format(selection, marker)).toEqual({
    value: `a${marker}BC${marker}d`,
    start: caret,
    end: caret,
  });
});

it("ставит курсор между маркерами при пустом выделении", () => {
  expect(format({ value: "ab", start: 1, end: 1 }, "**")).toEqual({
    value: "a****b",
    start: 3,
    end: 3,
  });
});

it.each([
  ["1. ", "A\n1. BC\n2. DEF"],
  ["- ", "A\n- BC\n- DEF"],
  ["## ", "A\n## BC\n## DEF"],
])("применяет %j от начала первой затронутой строки", (marker, expected) => {
  const caret = expected.length - 1;

  expect(format({ value: "A\nBC\nDEF", start: 3, end: 7 }, marker)).toEqual({
    value: expected,
    start: caret,
    end: caret,
  });
});

it("возвращает текст и выделение в обе стороны и сбрасывает повтор после правки", () => {
  const history = createHistory();
  const second = insertText(selection, "2");
  const third = insertText(second, "3");

  expect(history.undo(selection)).toBeUndefined();
  expect(history.redo(selection)).toBeUndefined();

  history.record(selection);
  history.record(second);
  expect(history.undo(third)).toEqual(second);
  expect(history.undo(second)).toEqual(selection);
  expect(history.redo(selection)).toEqual(second);
  expect(history.redo(second)).toEqual(third);

  history.undo(third);
  history.record(second);
  expect(history.redo(selection)).toBeUndefined();
});

it("очищает обе стороны истории при замене текста", () => {
  const history = createHistory();
  const second = insertText(selection, "2");

  history.record(selection);
  history.record(second);
  history.undo(insertText(second, "3"));
  history.clear();

  expect(history.undo(second)).toBeUndefined();
  expect(history.redo(second)).toBeUndefined();
});
