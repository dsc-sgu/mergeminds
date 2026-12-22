import { expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { format, insertText } from "./editing.shared.ts";

function select(doc: string, anchor: number, head: number) {
  return EditorState.create({ doc, selection: { anchor, head } });
}

it.each(["**", "🎨", "x\ny", ""])("заменяет выделение буквальным текстом %j", (text) => {
  const state = select("aBCd", 1, 3);
  const next = state.update(insertText(state, text)).state;

  expect(next.doc.toString()).toBe("a" + text + "d");
  expect(next.selection.main.empty).toBe(true);
  expect(next.selection.main.head).toBe(1 + text.length);
});

it("снимает выделение без правки при вставке того же текста", () => {
  const state = select("aBCd", 1, 3);
  const transaction = state.update(insertText(state, "BC"));

  expect(transaction.docChanged).toBe(false);
  expect(transaction.state.selection.main.empty).toBe(true);
  expect(transaction.state.selection.main.head).toBe(3);
});

it.each(["*", "**"])("оборачивает выделение в %s и оставляет курсор внутри", (marker) => {
  const state = select("aBCd", 1, 3);
  const next = state.update(format(state, marker)).state;

  expect(next.doc.toString()).toBe(`a${marker}BC${marker}d`);
  expect(next.selection.main.head).toBe(3 + marker.length);
});

it("ставит курсор между маркерами при пустом выделении", () => {
  const state = select("ab", 1, 1);
  const next = state.update(format(state, "**")).state;

  expect(next.doc.toString()).toBe("a****b");
  expect(next.selection.main.head).toBe(3);
});

it.each([
  ["1. ", "A\n1. BC\n2. DEF"],
  ["- ", "A\n- BC\n- DEF"],
  ["## ", "A\n## BC\n## DEF"],
])("применяет %j от начала первой затронутой строки", (marker, expected) => {
  const state = select("A\nBC\nDEF", 3, 7);
  const next = state.update(format(state, marker)).state;

  expect(next.doc.toString()).toBe(expected);
  expect(next.selection.main.head).toBe(expected.length - 1);
});
