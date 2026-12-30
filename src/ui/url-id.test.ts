import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import { expect, it } from "vitest";
import { z } from "zod";
import { urlId } from "./url-id.ui.ts";

it.each([1, Number.MAX_SAFE_INTEGER, "1", "42", "9007199254740993", "9223372036854775807"])(
  "сохраняет значение и тип ID %j при переходе по ссылке",
  (groupId) => {
    const search = defaultStringifySearch({ groupId });
    const params = z.object({ groupId: urlId }).parse(defaultParseSearch(search));

    expect(params.groupId).toBe(groupId);
  },
);

it.each([
  0,
  -1,
  1.5,
  Number.MAX_SAFE_INTEGER + 1,
  true,
  null,
  "",
  "0",
  "01",
  "-1",
  "+1",
  " 1",
  "1 ",
  "0xff",
  "1e2",
  "1.5",
  "1a",
  "a1",
  "9223372036854775808",
  "10000000000000000000",
])("отклоняет недопустимый ID %j", (value) => {
  expect(urlId.safeParse(value).success).toBe(false);
});
