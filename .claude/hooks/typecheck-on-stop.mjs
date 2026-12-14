#!/usr/bin/env node
// Hook Stop del kit redmoon: prima che Claude chiuda il turno, controlla i tipi TypeScript
// delle app modificate (app/frontend, app/mobile, app/backend). Se ci sono errori, li rimanda
// a Claude (exit 2) perché li corregga. Salta le app senza dipendenze installate.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const out = [];
try {
  let d = ""; for await (const c of process.stdin) d += c;
  const input = d ? JSON.parse(d) : {};
  if (input.stop_hook_active) process.exit(0); // già rimandato indietro una volta: non insistere
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const state = join(root, ".claude", ".stato", "modificati.json");
  if (!existsSync(state)) process.exit(0);
  const apps = JSON.parse(readFileSync(state, "utf8"));
  for (const app of apps) {
    const dir = join(root, app);
    const tsc = join(dir, "node_modules", "typescript", "bin", "tsc");
    if (!existsSync(join(dir, "tsconfig.json")) || !existsSync(tsc)) continue;
    const pkg = (() => { try { return JSON.parse(readFileSync(join(dir, "package.json"), "utf8")); } catch { return {}; } })();
    let r;
    if (pkg.scripts?.typecheck) {
      r = spawnSync("npm", ["run", "--silent", "typecheck"], { cwd: dir, encoding: "utf8", timeout: 150_000, shell: process.platform === "win32" });
    } else {
      const cfg = readFileSync(join(dir, "tsconfig.json"), "utf8");
      const args = /"references"\s*:/.test(cfg) ? ["-b"] : ["--noEmit", "-p", "tsconfig.json"];
      r = spawnSync(process.execPath, [tsc, ...args], { cwd: dir, encoding: "utf8", timeout: 150_000 });
    }
    if (r.status !== 0 && !r.error) {
      const text = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(0, 40).join("\n");
      out.push(`${app}:\n${text}`);
    }
  }
  if (out.length) {
    process.stderr.write(`[kit redmoon] Errori di tipo TypeScript nelle app modificate: correggili prima di chiudere.\n\n${out.join("\n\n")}\n`);
    process.exit(2);
  }
  rmSync(state, { force: true });
} catch {}
process.exit(0);
