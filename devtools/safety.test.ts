import { describe, expect, it } from "vitest";
import { isAuthorized, isDevDatabase } from "./safety.ts";
import { courseFromPath, GENERATE_PATH, parseId } from "./protocol.ts";

describe("локальные границы DevTools", () => {
  const database = "postgres://mm:mm@127.0.0.1:54329";

  it.each([`${database}/mm`, `${database}/mm_devtools_${"ab".repeat(16)}`])(
    "разрешает %s",
    (url) => {
      expect(isDevDatabase(url)).toBe(true);
    },
  );

  it.each([
    undefined,
    "",
    "?",
    "https://127.0.0.1:54329/mm",
    `${database}/mm?host=/run/postgresql`,
    `${database}/mm#unexpected`,
    `${database}/production`,
    `${database}/nested/mm_devtools_${"a".repeat(32)}`,
    `${database}/mm_devtools_${"g".repeat(32)}`,
    `${database}/mm_devtools_${"a".repeat(31)}`,
    `${database}/mm_devtools_${"a".repeat(33)}`,
    "postgres://mm:mm@192.168.0.1:54329/mm",
    "postgres://mm:mm@127.0.0.1:5432/mm",
  ])("блокирует %s", (url) => {
    expect(isDevDatabase(url)).toBe(false);
  });

  const valid = {
    peer: "127.0.0.1",
    host: "127.0.0.1:4318",
    origin: "http://127.0.0.1:4318",
    token: "a".repeat(64),
  };

  it("пропускает запрос с ключом из того же loopback-origin", () => {
    expect(isAuthorized(valid, valid.token)).toBe(true);
  });

  it.each([
    { peer: "192.168.0.1" },
    { host: undefined },
    { host: "127.0.0.1:abc" },
    { host: "evil127.0.0.1:4318", origin: "http://evil127.0.0.1:4318" },
    { host: "127.0.0.1:4318.evil", origin: "http://127.0.0.1:4318.evil" },
    { host: "public.example:4318", origin: "http://public.example:4318" },
    { origin: "https://127.0.0.1:4318" },
    { origin: "http://127.0.0.1:4317" },
    { origin: undefined },
    { token: undefined },
    { token: "" },
    { token: "a" },
    { token: "b".repeat(64) },
  ])("отклоняет подмену %j", (patch) => {
    expect(isAuthorized({ ...valid, ...patch }, valid.token)).toBe(false);
  });
});

it("выбирает курс только по положительному bigint в URL", () => {
  expect(courseFromPath("/courses/15/students")).toBe(15n);
  expect(courseFromPath("/courses/1")).toBe(1n);
  expect(courseFromPath("/prefix/courses/1")).toBeNull();
  expect(courseFromPath("/courses/new")).toBeNull();

  expect(parseId("9223372036854775807")).toBe(9223372036854775807n);
  expect(parseId("9223372036854775808")).toBeNull();

  expect(parseId("0")).toBeNull();
  expect(parseId("1tail")).toBeNull();
  expect(parseId("-1")).toBeNull();
  expect(parseId(null)).toBeNull();
  expect(parseId("10000000000000000000")).toBeNull();
});

it("сохраняет выделенный HTTP-путь генератора", () => {
  expect(GENERATE_PATH).toBe("/__mm_devtools/generate");
});
