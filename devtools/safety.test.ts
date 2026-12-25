import { describe, expect, it } from "vitest";
import { isSameOrigin, isDevDatabase } from "./safety.ts";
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

  it.each(["localhost:49537", "127.0.0.1:4318", "192.168.0.2:4318", "dev.example.test"])(
    "принимает запрос со страницы приложения на %s",
    (host) => {
      expect(isSameOrigin({ host, origin: `http://${host}`, https: false })).toBe(true);
      expect(isSameOrigin({ host, origin: `https://${host}`, https: true })).toBe(true);
    },
  );

  it.each([
    { origin: "http://localhost:4317" },
    { origin: "http://other.example.test:4318" },
    { origin: "https://localhost:4318" },
    { origin: undefined },
    { host: undefined, origin: "http://undefined" },
  ])("отклоняет подмену %j", (patch) => {
    expect(isSameOrigin({ host: "localhost:4318", https: false, ...patch })).toBe(false);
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
