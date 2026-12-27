import { expect, it } from "vitest";
import { emptySelection, hasSelectionChanged, selectionReducer } from "./student-selection.ui.ts";

const ivan = { id: 11n, groupId: 1n, fullName: "Иван", email: "ivan@example.test" };
const olga = { id: 12n, groupId: 2n, fullName: "Ольга", email: "olga@example.test" };

function prepareTransfer() {
  const selected = selectionReducer(emptySelection("all"), { type: "toggle", student: ivan });
  const transfer = selectionReducer(selected, { type: "target", groupId: olga.groupId });

  return { selected, transfer };
}

it("запоминает исходную подгруппу и сбрасывает цель, если она стала исходной", () => {
  const { selected, transfer } = prepareTransfer();
  const both = selectionReducer(transfer, { type: "toggle", student: olga });
  const remaining = selectionReducer(both, { type: "toggle", student: olga });

  expect(transfer.selection).toEqual(new Map([[11n, 1n]]));
  expect(transfer.targetGroupId).toBe(2n);
  expect(both.selection).toEqual(
    new Map([
      [11n, 1n],
      [12n, 2n],
    ]),
  );
  expect(both.targetGroupId).toBeNull();
  expect(remaining).toEqual(selected);
});

it("заменяет выделение видимыми строками и сохраняет только доступную цель", () => {
  const { transfer } = prepareTransfer();
  const first = selectionReducer(transfer, { type: "selectAll", students: [ivan] });
  const second = selectionReducer(transfer, { type: "selectAll", students: [olga] });

  expect(first).toEqual(transfer);
  expect(second.selection).toEqual(new Map([[12n, 2n]]));
  expect(second.targetGroupId).toBeNull();
  expect(selectionReducer(second, { type: "selectAll", students: [] })).toEqual(
    emptySelection("all"),
  );
});

it("диалог для другой строки не меняет выделение и цель перевода", () => {
  const { transfer } = prepareTransfer();
  const dialog = selectionReducer(transfer, { type: "removal", students: [olga] });

  expect(dialog.studentsToRemove).toEqual([olga]);
  expect(selectionReducer(dialog, { type: "removal" })).toEqual(transfer);
  expect(selectionReducer(dialog, { type: "clear", groupId: 2n })).toEqual({
    groupId: 2n,
    selection: new Map(),
    targetGroupId: null,
  });
});

it("обнаруживает исчезновение или перевод выделенного студента независимо от порядка строк", () => {
  const { selection } = selectionReducer(emptySelection("all"), {
    type: "selectAll",
    students: [ivan, olga],
  });

  expect(hasSelectionChanged(selection, [olga, ivan])).toBe(false);
  expect(hasSelectionChanged(selection, [ivan])).toBe(true);
  expect(hasSelectionChanged(selection, [ivan, { ...olga, groupId: ivan.groupId }])).toBe(true);
});
