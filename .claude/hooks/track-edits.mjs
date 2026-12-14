#!/usr/bin/env node
// Hook PostToolUse (Edit|Write|MultiEdit) del kit redmoon: annota quali app sono state modificate,
// così il controllo dei tipi a fine turno (typecheck-on-stop.mjs) lavora solo dove serve.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

try {
  let d = ""; for await (const c of process.stdin) d += c;
  const input = JSON.parse(d);
  const file = String(input?.tool_input?.file_path ?? "");
  if (!/\.(ts|tsx|mts|cts)$/.test(file)) process.exit(0);
  const root = process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd();
  const rel = relative(root, file).split(sep).join("/");
  const m = /^app\/([^/]+)\//.exec(rel);
  if (!m) process.exit(0);
  const dir = join(root, ".claude", ".stato");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "modificati.json");
  let list = [];
  try { list = JSON.parse(readFileSync(path, "utf8")); } catch {}
  if (!list.includes(`app/${m[1]}`)) list.push(`app/${m[1]}`);
  writeFileSync(path, JSON.stringify(list));
} catch {}
process.exit(0);
