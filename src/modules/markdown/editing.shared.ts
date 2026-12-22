import { type EditorState, type TransactionSpec } from "@codemirror/state";

export function insertText(state: EditorState, text: string): TransactionSpec {
  const { from, to } = state.selection.main;

  if (state.sliceDoc(from, to) === text) {
    return { selection: { anchor: to } };
  }

  return state.replaceSelection(text);
}

export function format(state: EditorState, marker: string): TransactionSpec {
  const { from, to } = state.selection.main;

  if (marker === "*" || marker === "**") {
    return {
      changes: { from, to, insert: marker + state.sliceDoc(from, to) + marker },
      selection: { anchor: to + marker.length },
    };
  }

  const start = state.doc.lineAt(from).from;
  const insert = state
    .sliceDoc(start, to)
    .split("\n")
    .map((line, i) => (marker === "1. " ? `${i + 1}. ` : marker) + line)
    .join("\n");

  return { changes: { from: start, to, insert }, selection: { anchor: start + insert.length } };
}
