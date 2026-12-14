#!/usr/bin/env node
// Scrive i file .env LOCALI (esclusi da git) con indirizzi e chiavi di Supabase locale,
// leggendoli da `npx supabase status -o json`. Non stampa mai i valori, solo i nomi.
// Uso: node scripts/env-supabase-locale.mjs            (Supabase locale avviato)
//      node scripts/env-supabase-locale.mjs --da file.json   (prova senza Docker)
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";

const i = process.argv.indexOf("--da");
let raw;
try {
  raw = i > 0 ? readFileSync(process.argv[i + 1], "utf8") : execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
} catch {
  console.error("Supabase locale non risponde: apri Docker Desktop e lancia `npx supabase start`.");
  process.exit(1);
}
const s = JSON.parse(raw.slice(raw.indexOf("{")));
const pick = (...re) => {
  for (const r of re) for (const [k, v] of Object.entries(s)) if (r.test(k) && typeof v === "string" && v) return v;
  return "";
};
const url = pick(/^API_URL$/i, /API.?URL/i);
const anon = pick(/^ANON_KEY$/i, /PUBLISHABLE/i, /ANON/i);
const service = pick(/^SERVICE_ROLE_KEY$/i, /SECRET_KEY/i, /SERVICE/i);
if (!url || !anon || !service) {
  console.error("Non trovo URL e chiavi nell'output di `supabase status`. Campi presenti: " + Object.keys(s).join(", "));
  process.exit(1);
}
const lanIp = Object.values(networkInterfaces()).flat().find((n) => n && n.family === "IPv4" && !n.internal)?.address ?? "localhost";
const mobileUrl = url.replace(/127\.0\.0\.1|localhost/, lanIp);

/** Aggiorna (o crea) un file .env sostituendo solo le chiavi indicate. */
function upsert(file, vars) {
  const dir = file.split("/").slice(0, -1).join("/");
  if (dir && !existsSync(dir)) return null;
  let text = existsSync(file) ? readFileSync(file, "utf8") : "";
  for (const [k, v] of Object.entries(vars)) {
    const line = `${k}=${v}`;
    const re = new RegExp(`^${k}=.*$`, "m");
    text = re.test(text) ? text.replace(re, line) : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
  }
  writeFileSync(file, text);
  return Object.keys(vars);
}

const done = [
  ["app/backend/.env", upsert("app/backend/.env", { PORT: "3000", CORS_ORIGINS: "http://localhost:5173", SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service })],
  ["app/frontend/.env.local", upsert("app/frontend/.env.local", { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon, VITE_API_URL: "http://localhost:3000" })],
  ["app/mobile/.env", upsert("app/mobile/.env", { EXPO_PUBLIC_SUPABASE_URL: mobileUrl, EXPO_PUBLIC_SUPABASE_ANON_KEY: anon, EXPO_PUBLIC_API_URL: `http://${lanIp}:3000` })],
];
for (const [f, keys] of done) console.log(keys ? `${f}: ${keys.join(", ")}` : `${f}: cartella assente, saltato`);
