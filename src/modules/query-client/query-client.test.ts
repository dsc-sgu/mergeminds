import { describe, expect, it } from "vitest";
import { createQueryClient } from "./public.ui.ts";

describe("createQueryClient", () => {
  it("различает типы, соседние большие ID и порядок элементов во вложенных ключах", () => {
    const client = createQueryClient();
    const values = [
      1,
      2,
      true,
      false,
      1n,
      "1",
      "#1",
      "##1",
      "1n",
      9007199254740992n,
      9007199254740993n,
    ];

    for (const value of values) {
      client.setQueryData([{ filters: [{ id: value, page: 1 }], tags: ["a", "b"] }], value);
    }

    for (const value of values) {
      const filters = [{ page: 1, id: value }];

      expect(client.getQueryData([{ tags: ["a", "b"], filters }])).toBe(value);
      expect(client.getQueryData([{ tags: ["b", "a"], filters }])).toBeUndefined();
    }
  });

  it("сохраняет глобальный срок свежести запросов", () => {
    expect(createQueryClient().getDefaultOptions().queries?.staleTime).toBe(30_000);
  });

  it("различает массив, объект с числовыми ключами и null", () => {
    const client = createQueryClient();

    client.setQueryData([[1n]], "array");
    client.setQueryData([{ 0: 1n }], "object");
    client.setQueryData([null], "null");

    expect(client.getQueryData([[1n]])).toBe("array");
    expect(client.getQueryData([{ 0: 1n }])).toBe("object");
    expect(client.getQueryData([null])).toBe("null");
  });
});
