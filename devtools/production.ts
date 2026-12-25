import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { glob, readFile } from "node:fs/promises";
import { test } from "node:test";

const marker =
  /__mm_devtools|mm-devtools|DevTools · курс|devtools\/panel\.browser|devtools\/generate\.server/;

await test("production-артефакты и HTTP не содержат DevTools", { timeout: 20000 }, async () => {
  for (const directory of [".output/public", ".output/server"]) {
    let scanned = 0;

    for await (const file of glob(`${directory}/**/*.{js,mjs,cjs,html,json,map}`)) {
      assert.doesNotMatch(await readFile(file, "utf8"), marker, file);
      scanned++;
    }

    assert.ok(scanned > 0, `Отсутствуют артефакты в ${directory}. Сначала соберите приложение.`);
  }

  const server = spawn(process.execPath, [".output/server/index.mjs"], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: "0",
      DATABASE_URL: "postgres://unused:unused@127.0.0.1:1/mm",
      MM_DEVTOOLS_TOKEN: "a".repeat(64),
    },
  });
  const closed = once(server, "close");

  try {
    const [output] = await once(server.stdout, "data", { signal: AbortSignal.timeout(10000) });
    const origin = String(output).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];

    assert.ok(origin, String(output));

    const home = await fetch(origin);
    const page = await fetch(`${origin}/courses/1/students`);
    const api = await fetch(`${origin}/__mm_devtools/generate?courseId=1&groupId=1&amount=1`, {
      method: "POST",
      headers: { "x-mm-devtools-token": "a".repeat(64), Origin: origin },
    });
    const recovered = await fetch(`${origin}/devtools/panel.browser.tsx`);

    assert.equal(home.status, 200);
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), marker);
    assert.equal(api.status, 404);
    assert.doesNotMatch(await api.text(), marker);
    assert.doesNotMatch(recovered.headers.get("content-type") ?? "", /javascript/);
  } finally {
    server.kill("SIGTERM");
    await closed;
  }
});
