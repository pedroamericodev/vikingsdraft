// Recria o banco de teste do zero e roda o vitest. Só toca no arquivo de
// teste — nunca no dev.db. TEST_DB_NAME permite suites paralelas isoladas.
import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const name = (process.env.TEST_DB_NAME ?? "test").replace(/[^a-z0-9_-]/gi, "");
const testDb = path.join(root, "prisma", `${name}.db`);
for (const f of [testDb, testDb + "-journal"]) rmSync(f, { force: true });

const env = { ...process.env, DATABASE_URL: `file:./${name}.db` };
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const run = (args) => {
  const r = spawnSync(npx, args, { stdio: "inherit", env, cwd: root, shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run(["prisma", "migrate", "deploy"]);
run(["vitest", "run", ...process.argv.slice(2)]);
