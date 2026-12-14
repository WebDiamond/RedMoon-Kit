// Copia i pacchetti di electron-builder in out/<piattaforma> (le cartelle che il Deploy carica su Steam)
// e aggiunge le librerie redistribuibili di Steam accanto all'eseguibile.
import { cpSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const map = { windows: "release/win-unpacked", linux: "release/linux-unpacked" };
const redist = { windows: "steam_api64.dll", linux: "libsteam_api.so" };

function find(dir, name) {
  if (!existsSync(dir)) return null;
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    if (e === name) return p;
    if (statSync(p).isDirectory()) {
      const f = find(p, name);
      if (f) return f;
    }
  }
  return null;
}

// Piattaforme richieste: "windows" (predefinita) e/o "linux"
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : ["windows"];
for (const p of wanted) if (!(p in map)) throw new Error(`Piattaforma sconosciuta: ${p}`);

rmSync(path.join(root, "out"), { recursive: true, force: true });
for (const [platform, from] of Object.entries(map).filter(([p]) => wanted.includes(p))) {
  const src = path.join(root, from);
  if (!existsSync(src)) throw new Error(`Manca ${from}: electron-builder non ha prodotto la build ${platform}`);
  const dest = path.join(root, "out", platform);
  cpSync(src, dest, { recursive: true });
  if (existsSync(path.join(dest, "steam_appid.txt"))) throw new Error("steam_appid.txt non va mai distribuito");
  const lib = find(path.join(root, "node_modules/@pipelab/steamworks.js"), redist[platform]);
  if (!lib) throw new Error(`Libreria ${redist[platform]} non trovata nel pacchetto steamworks`);
  cpSync(lib, path.join(dest, redist[platform]));
  console.log(`out/${platform} pronto`);
}
