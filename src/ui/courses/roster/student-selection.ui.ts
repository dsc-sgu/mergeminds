import { useEffect, useReducer } from "react";
import type { CourseOutputs } from "../client.ui.ts";
import { notifySelectionCleared } from "../shared/notices.ui.ts";

type Roster = CourseOutputs["roster"];
type Students = Roster["students"];

export type GroupFilterValue = bigint | "all";

type State = {
  selection: ReadonlyMap<bigint, Students[number]>;
  targetGroupId: bigint | null;
  studentsToRemove?: Students;
};

export function emptySelection(): State {
  return { selection: new Map(), targetGroupId: null };
}

type Action =
  | { type: "toggle"; student: Students[number] }
  | { type: "selectAll"; students: Students }
  | { type: "target"; groupId: bigint | null }
  | { type: "removal"; students?: Students }
  | { type: "clear" };

export function selectionReducer(state: State, action: Action): State {
  switch (action.type) {
    case "clear":
      return emptySelection();
    case "removal":
      return { ...state, studentsToRemove: action.students };
    case "target":
      return { ...state, targetGroupId: action.groupId };
    case "selectAll":
      return withSelection(state, new Map(action.students.map((s) => [s.id, s])));
    case "toggle": {
      const { id } = action.student;
      const selection = new Map(state.selection);

      if (selection.has(id)) {
        selection.delete(id);
      } else {
        selection.set(id, action.student);
      }

      return withSelection(state, selection);
    }
  }
}

function withSelection(state: State, selection: Map<bigint, Students[number]>): State {
  const targetGroupId = [...selection.values()].some((s) => s.groupId === state.targetGroupId)
    ? null
    : state.targetGroupId;

  return { ...state, selection, targetGroupId };
}

export function hasSelectionChanged(selection: State["selection"], selected: Students) {
  return (
    selected.length !== selection.size ||
    selected.some((student) => {
      const original = selection.get(student.id);

      return (
        !original || original.groupId !== student.groupId || original.version !== student.version
      );
    })
  );
}

export function useStudentSelection(
  roster: Roster,
  activeGroupId: GroupFilterValue,
  isPending: boolean,
) {
  const [state, dispatch] = useReducer(selectionReducer, undefined, emptySelection);
  const visible = roster.students.filter(
    (s) => activeGroupId === "all" || s.groupId === activeGroupId,
  );
  const selected = visible.filter((s) => state.selection.has(s.id));

  // Собственная мутация обновляет состав до вызова onSuccess.
  const isSelectionStale = !isPending && hasSelectionChanged(state.selection, selected);

  useEffect(() => {
    if (isSelectionStale) {
      dispatch({ type: "clear" });
      notifySelectionCleared();
    }
  }, [isSelectionStale]);

  const { selection, targetGroupId, studentsToRemove } = isSelectionStale
    ? emptySelection()
    : state;
  const sources = new Set([...selection.values()].map((s) => s.groupId));
  const targets = roster.groups.filter((group) => !sources.has(group.id));

  return {
    selectedStudents: isSelectionStale ? [] : selected,
    studentsToRemove,
    table: {
      visible,
      selection,
      toggle: (student: Students[number]) => dispatch({ type: "toggle", student }),
      toggleAll: (checked: boolean) =>
        dispatch({ type: "selectAll", students: checked ? visible : [] }),
    },
    transfer: {
      targets,
      targetGroupId: targets.some((g) => g.id === targetGroupId) ? targetGroupId : null,
      onTargetChange: (id: bigint | null) => dispatch({ type: "target", groupId: id }),
    },
    setStudentsToRemove: (students?: Students) => dispatch({ type: "removal", students }),
    clearSelection: () => dispatch({ type: "clear" }),
  };
}
