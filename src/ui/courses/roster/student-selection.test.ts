import { describe, expect, it } from "vitest";
import { emptySelection, hasSelectionChanged, selectionReducer } from "./student-selection.ui.ts";

const ivan = { id: 11n, groupId: 1n, version: 1, fullName: "Иван", email: "ivan@example.test" };
const olga = { id: 12n, groupId: 2n, version: 1, fullName: "Ольга", email: "olga@example.test" };

describe("selectionReducer", () => {
  function prepareIvanTransferToOlgaGroup() {
    const selectedIvan = selectionReducer(emptySelection(), { type: "toggle", student: ivan });

    return selectionReducer(selectedIvan, { type: "target", groupId: olga.groupId });
  }

  it("при выборе цели перевода сохраняет исходную подгруппу студента", () => {
    const transfer = prepareIvanTransferToOlgaGroup();

    expect(transfer.selection).toEqual(new Map([[ivan.id, ivan]]));
    expect(transfer.targetGroupId).toBe(olga.groupId);
  });

  it("при выделении студента из целевой подгруппы сбрасывает цель и оставляет обоих выделенными", () => {
    const selected = selectionReducer(prepareIvanTransferToOlgaGroup(), {
      type: "toggle",
      student: olga,
    });

    expect(selected.selection).toEqual(
      new Map([
        [ivan.id, ivan],
        [olga.id, olga],
      ]),
    );
    expect(selected.targetGroupId).toBeNull();
  });

  it("не восстанавливает сброшенную цель после снятия выделения со студента", () => {
    const selected = selectionReducer(prepareIvanTransferToOlgaGroup(), {
      type: "toggle",
      student: olga,
    });
    const onlyIvan = selectionReducer(selected, { type: "toggle", student: olga });

    expect(onlyIvan.selection).toEqual(new Map([[ivan.id, ivan]]));
    expect(onlyIvan.targetGroupId).toBeNull();
  });

  it("при выделении всех видимых студентов сохраняет доступную цель перевода", () => {
    const transfer = prepareIvanTransferToOlgaGroup();

    expect(selectionReducer(transfer, { type: "selectAll", students: [ivan] })).toEqual(transfer);
  });

  it("заменяет выделение видимыми студентами и сбрасывает недоступную цель", () => {
    const selected = selectionReducer(prepareIvanTransferToOlgaGroup(), {
      type: "selectAll",
      students: [olga],
    });

    expect(selected.selection).toEqual(new Map([[olga.id, olga]]));
    expect(selected.targetGroupId).toBeNull();
  });

  it("снимает выделение при передаче пустого списка в selectAll", () => {
    const selected = selectionReducer(emptySelection(), { type: "toggle", student: olga });

    expect(selectionReducer(selected, { type: "selectAll", students: [] })).toEqual(
      emptySelection(),
    );
  });

  it("открывает диалог исключения для другой строки, сохраняя выделение и цель перевода", () => {
    const transfer = prepareIvanTransferToOlgaGroup();
    const dialog = selectionReducer(transfer, { type: "removal", students: [olga] });

    expect(dialog).toEqual({ ...transfer, studentsToRemove: [olga] });
  });

  it("при отмене исключения закрывает диалог и сохраняет подготовленный перевод", () => {
    const transfer = prepareIvanTransferToOlgaGroup();
    const dialog = selectionReducer(transfer, { type: "removal", students: [olga] });

    expect(selectionReducer(dialog, { type: "removal" })).toEqual(transfer);
  });

  it("при полном сбросе очищает выделение, цель перевода и диалог исключения", () => {
    const dialog = selectionReducer(prepareIvanTransferToOlgaGroup(), {
      type: "removal",
      students: [olga],
    });

    expect(selectionReducer(dialog, { type: "clear" })).toEqual(emptySelection());
  });
});

describe("hasSelectionChanged", () => {
  const selection = new Map([
    [ivan.id, ivan],
    [olga.id, olga],
  ]);

  it("обнаруживает смену версии без смены подгруппы", () => {
    expect(hasSelectionChanged(selection, [ivan, { ...olga, version: 3 }])).toBe(true);
  });

  it("обнаруживает новое участие того же студента", () => {
    expect(hasSelectionChanged(selection, [ivan, { ...olga, id: 13n }])).toBe(true);
  });

  it("игнорирует изменение порядка строк", () => {
    expect(hasSelectionChanged(selection, [olga, ivan])).toBe(false);
  });

  it("обнаруживает исчезновение выделенного студента", () => {
    expect(hasSelectionChanged(selection, [ivan])).toBe(true);
  });

  it("обнаруживает перевод выделенного студента в другую подгруппу", () => {
    expect(hasSelectionChanged(selection, [ivan, { ...olga, groupId: ivan.groupId }])).toBe(true);
  });
});
