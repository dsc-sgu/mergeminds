import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from "react";
import { createHistory, format, insertText, type Snapshot } from "./editing.shared.ts";

type SelectionRange = Pick<Snapshot, "start" | "end">;

function snapshot(field: HTMLTextAreaElement): Snapshot {
  return { value: field.value, start: field.selectionStart, end: field.selectionEnd };
}

export function useTextEditing(value: string, onChange: (value: string) => void) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [history] = useState(createHistory);
  const expectedValue = useRef(value);
  const beforeInputSnapshot = useRef<Snapshot | null>(null);
  const pendingSelection = useRef<SelectionRange | null>(null);

  function focus(next: SelectionRange) {
    field.current?.focus();
    field.current?.setSelectionRange(next.start, next.end);
  }

  useLayoutEffect(() => {
    // Внешняя замена текста начинает новую историю редактирования.
    if (value !== expectedValue.current) {
      history.clear();
      beforeInputSnapshot.current = null;
      pendingSelection.current = null;
      expectedValue.current = value;
    }

    if (pendingSelection.current) {
      focus(pendingSelection.current);
      pendingSelection.current = null;
    }
  }, [value, history]);

  function restore(next: Snapshot) {
    if (next.value === field.current?.value) {
      focus(next);

      return;
    }

    pendingSelection.current = { start: next.start, end: next.end };
    expectedValue.current = next.value;
    onChange(next.value);
  }

  function edit(transform: (selection: Snapshot) => Snapshot) {
    if (!field.current) {
      return;
    }

    const previous = snapshot(field.current);
    const next = transform(previous);

    if (next.value !== previous.value) {
      history.record(previous);
    }

    restore(next);
  }

  const inputProps = {
    value,
    onBeforeInput(event) {
      beforeInputSnapshot.current = snapshot(event.currentTarget);
    },
    onChange(event) {
      const previous = beforeInputSnapshot.current;

      beforeInputSnapshot.current = null;
      history.record(
        previous?.value === value ? previous : { value, start: value.length, end: value.length },
      );
      expectedValue.current = event.currentTarget.value;
      onChange(event.currentTarget.value);
    },
    onKeyDown(event) {
      if (!(event.ctrlKey || event.metaKey) || !["KeyZ", "KeyY"].includes(event.code)) {
        return;
      }

      event.preventDefault();
      const backwards = event.code === "KeyZ" && !event.shiftKey;
      const current = snapshot(event.currentTarget);
      const next = backwards ? history.undo(current) : history.redo(current);

      if (next) {
        restore(next);
      }
    },
  } satisfies TextareaHTMLAttributes<HTMLTextAreaElement>;

  return {
    field,
    inputProps,
    insertText: (text: string) => edit((selection) => insertText(selection, text)),
    format: (marker: string) => edit((selection) => format(selection, marker)),
  };
}
