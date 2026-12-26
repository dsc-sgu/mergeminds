import { expect, it } from "vitest";
import { studentProfiles } from "./student-names.server.ts";
import { MAX_STUDENTS } from "./protocol.ts";

it("создаёт максимальную партию без однофамильцев с одинаковым именем", () => {
  const ids = Array.from({ length: MAX_STUDENTS }, (_, index) => BigInt(index + 1));
  const profiles = studentProfiles(ids);

  expect(new Set(profiles.map((p) => p.fullName)).size).toBe(MAX_STUDENTS);
  expect(profiles.map((p) => p.id)).toEqual(ids);
  for (const { fullName, email, id } of profiles) {
    expect(fullName).toMatch(/^[А-ЯЁ][а-яё]+ [А-ЯЁ][а-яё]+$/);
    expect(email).toMatch(/^[a-z]+\.[a-z]+\d+@example\.test$/);
    expect(email.endsWith(`${id}@example.test`)).toBe(true);
  }
});
