import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const cacheDir = await mkdtemp(join(tmpdir(), "mm-devtools-vite-"));
const server = await createServer({
  cacheDir,
  server: { host: "127.0.0.1", port: 4317, strictPort: true },
});

process.once("SIGTERM", () => {
  void server.close().finally(() => rm(cacheDir, { recursive: true, force: true }));
});

await server.listen();
