import { useLayoutEffect, useMemo, useRef } from "react";
import { useComputedColorScheme } from "@mantine/core";
import { Compartment, type Extension, EditorState, type TransactionSpec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { history, isolateHistory, redo, standardKeymap, undo } from "@codemirror/commands";
import { getHotkeyHandler } from "@mantine/hooks";
import { format, insertText } from "./editing.shared.ts";

const physicalKeys = { usePhysicalKeys: true };
const shortcuts = EditorView.domEventHandlers({
  keydown(event, view) {
    getHotkeyHandler([
      ["mod+z", () => undo(view), physicalKeys],
      ["mod+shift+z", () => redo(view), physicalKeys],
      ["mod+y", () => redo(view), physicalKeys],
    ])(event);

    return event.defaultPrevented;
  },
});

const appearance = new Compartment();

function editorState(doc: string, config: Extension, onChange: (value: string) => void) {
  return EditorState.create({
    doc,
    extensions: [
      history(),
      appearance.of(config),
      shortcuts,
      keymap.of(standardKeymap),
      EditorView.lineWrapping,
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChange(update.state.doc.toString());
        }
      }),
    ],
  });
}

export function useTextEditing(
  value: string,
  onChange: (value: string) => void,
  { label, required, errorId }: { label: string; required: boolean; errorId?: string },
) {
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const change = useRef(onChange);
  const scheme = useComputedColorScheme();

  const config = useMemo(
    () => [
      EditorView.darkTheme.of(scheme === "dark"),
      EditorView.contentAttributes.of({
        "aria-label": label,
        "aria-required": String(required),
        "aria-invalid": String(Boolean(errorId)),
        ...(errorId && { "aria-describedby": errorId }),
      }),
    ],
    [scheme, label, required, errorId],
  );

  useLayoutEffect(() => {
    change.current = onChange;
    const view = editor.current;

    if (!view) {
      editor.current = new EditorView({
        parent: container.current!,
        state: editorState(value, config, (text) => change.current(text)),
      });
    } else if (view.state.doc.toString() !== value) {
      // Только внешняя замена текста начинает новую историю.
      view.setState(editorState(value, config, (text) => change.current(text)));
    } else if (appearance.get(view.state) !== config) {
      view.dispatch({ effects: appearance.reconfigure(config) });
    }
  }, [value, onChange, config]);

  useLayoutEffect(
    () => () => {
      editor.current?.destroy();
      editor.current = null;
    },
    [],
  );

  function apply(
    command: (state: EditorState, argument: string) => TransactionSpec,
    argument: string,
  ) {
    const view = editor.current;

    if (!view) {
      return;
    }

    view.dispatch({
      ...command(view.state, argument),
      annotations: isolateHistory.of("full"),
      scrollIntoView: true,
    });
    view.focus();
  }

  return {
    container,
    insertText: (text: string) => apply(insertText, text),
    format: (marker: string) => apply(format, marker),
  };
}
