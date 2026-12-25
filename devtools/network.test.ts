import { afterEach, expect, it, vi } from "vitest";
import { configureNetwork, currentNetwork, experimentFetch } from "./network.browser.ts";

const address = "http://127.0.0.1:4317/rpc";
const network = { courseId: 1n, operation: "moveStudents", delay: 0, error: true } as const;

function call(path: string[], input: unknown, signal?: AbortSignal) {
  return experimentFetch(
    new Request(`${address}/${path.join("/")}`, { signal }),
    {},
    { context: {} },
    path,
    input,
  );
}

afterEach(() => {
  configureNetwork(undefined);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("ошибка заменяет только выбранную операцию того же курса", async () => {
  const native = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));

  vi.stubGlobal("fetch", native);
  const timer = vi.spyOn(globalThis, "setTimeout");

  configureNetwork(network);

  const result = await call(["courses", "moveStudents"], { courseId: 1n });

  expect(result.status).toBe(500);
  expect(await result.json()).toEqual({
    json: {
      defined: false,
      code: "INTERNAL_SERVER_ERROR",
      status: 500,
      message: "Ошибка DevTools",
    },
  });
  expect(native).not.toHaveBeenCalled();
  expect(timer).not.toHaveBeenCalled();
  timer.mockRestore();

  expect((await call(["courses", "moveStudents"], { courseId: 2n })).status).toBe(204);
  expect((await call(["courses", "addGroup"], { courseId: 1n })).status).toBe(204);
  expect((await call(["other", "moveStudents"], { courseId: 1n })).status).toBe(204);
  configureNetwork(undefined);
  expect((await call(["courses", "moveStudents"], { courseId: 1n })).status).toBe(204);
});

it("задерживает запрос и учитывает отмену до его отправки", async () => {
  const native = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));

  vi.stubGlobal("fetch", native);
  vi.useFakeTimers();
  configureNetwork({ ...network, operation: "roster", delay: 200, error: false });

  const pending = call(["courses", "roster"], 1n);

  await vi.advanceTimersByTimeAsync(199);
  expect(native).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect((await pending).status).toBe(204);

  const controller = new AbortController();
  const pendingAbort = call(["courses", "roster"], 1n, controller.signal);
  const rejected = expect(pendingAbort).rejects.toMatchObject({ name: "AbortError" });

  controller.abort();
  await vi.advanceTimersByTimeAsync(200);
  await rejected;
  expect(native).toHaveBeenCalledTimes(1);
});

it("сохраняет правило только для заданного курса", () => {
  expect(currentNetwork(1n)).toBeUndefined();
  configureNetwork(network);
  expect(currentNetwork(1n)).toEqual(network);
  expect(currentNetwork(2n)).toBeUndefined();
});
