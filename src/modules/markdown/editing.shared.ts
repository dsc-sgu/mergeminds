export type Snapshot = { value: string; start: number; end: number };

export function insertText({ value, start, end }: Snapshot, text: string): Snapshot {
  const caret = start + text.length;

  return { value: value.slice(0, start) + text + value.slice(end), start: caret, end: caret };
}

export function format(selection: Snapshot, marker: string): Snapshot {
  const { value, start, end } = selection;

  if (marker === "*" || marker === "**") {
    const caret = end + marker.length;

    return {
      ...insertText(selection, marker + value.slice(start, end) + marker),
      start: caret,
      end: caret,
    };
  }

  const lineStart = value.slice(0, start).lastIndexOf("\n") + 1;
  const replacement = value
    .slice(lineStart, end)
    .split("\n")
    .map((line, i) => (marker === "1. " ? `${i + 1}. ` : marker) + line)
    .join("\n");

  return insertText({ ...selection, start: lineStart }, replacement);
}

export function createHistory() {
  const undo: Snapshot[] = [];
  const redo: Snapshot[] = [];

  function step(from: Snapshot[], to: Snapshot[], current: Snapshot) {
    const next = from.pop();

    if (next) {
      to.push(current);
    }

    return next;
  }

  return {
    clear() {
      undo.length = 0;
      redo.length = 0;
    },
    record(previous: Snapshot) {
      undo.push(previous);
      redo.length = 0;
    },
    undo: (current: Snapshot) => step(undo, redo, current),
    redo: (current: Snapshot) => step(redo, undo, current),
  };
}
