import { useEffect, useReducer } from "react";
import type { CourseOutputs } from "./client.ui.ts";
import { notifySelectionCleared } from "./notices.ui.ts";

type Roster = CourseOutputs["roster"];
type Students = Roster["students"];

export type GroupFilterValue = bigint | "all";

type State = {
  groupId: GroupFilterValue;
  selection: ReadonlyMap<bigint, bigint>;
  targetGroupId: bigint | null;
  studentsToRemove?: Students;
};

export function emptySelection(groupId: GroupFilterValue): State {
  return { groupId, selection: new Map(), targetGroupId: null };
}

type Action =
  | { type: "toggle"; student: Students[number] }
  | { type: "selectAll"; students: Students }
  | { type: "target"; groupId: bigint | null }
  | { type: "removal"; students?: Students }
  | { type: "clear"; groupId: GroupFilterValue };

export function selectionReducer(state: State, action: Action): State {
  switch (action.type) {
    case "clear":
      return emptySelection(action.groupId);
    case "removal":
      return { ...state, studentsToRemove: action.students };
    case "target":
      return { ...state, targetGroupId: action.groupId };
    case "selectAll":
      return withSelection(state, new Map(action.students.map((s) => [s.id, s.groupId])));
    case "toggle": {
      const { id, groupId } = action.student;
      const selection = new Map(state.selection);

      if (selection.has(id)) {
        selection.delete(id);
      } else {
        selection.set(id, groupId);
      }

      return withSelection(state, selection);
    }
  }
}

function withSelection(state: State, selection: Map<bigint, bigint>): State {
  const targetGroupId = [...selection.values()].some((id) => id === state.targetGroupId)
    ? null
    : state.targetGroupId;

  return { ...state, selection, targetGroupId };
}

export function hasSelectionChanged(selection: State["selection"], selected: Students) {
  return (
    selected.length !== selection.size ||
    selected.some((student) => selection.get(student.id) !== student.groupId)
  );
}

export function useStudentSelection(roster: Roster, groupId: GroupFilterValue, isPending: boolean) {
  const [state, dispatch] = useReducer(selectionReducer, groupId, emptySelection);
  const activeGroupId = roster.groups.some((group) => group.id === groupId) ? groupId : "all";
  const visible = roster.students.filter(
    (s) => activeGroupId === "all" || s.groupId === activeGroupId,
  );
  const selected = visible.filter((s) => state.selection.has(s.id));

  const filterChanged = state.groupId !== groupId;

  // Собственная мутация обновляет состав до вызова onSuccess.
  const isSelectionStale =
    !isPending && !filterChanged && hasSelectionChanged(state.selection, selected);

  const shouldResetSelection = filterChanged || isSelectionStale;

  useEffect(() => {
    if (shouldResetSelection) {
      dispatch({ type: "clear", groupId });
    }

    if (isSelectionStale) {
      notifySelectionCleared();
    }
  }, [shouldResetSelection, isSelectionStale, groupId]);

  const { selection, targetGroupId, studentsToRemove } = shouldResetSelection
    ? emptySelection(groupId)
    : state;
  const sources = new Set(selection.values());
  const targets = roster.groups.filter((group) => !sources.has(group.id));

  return {
    activeGroupId,
    selectedStudents: shouldResetSelection ? [] : selected,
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
    clearSelection: () => dispatch({ type: "clear", groupId }),
  };
}
