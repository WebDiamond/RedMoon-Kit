#!/usr/bin/env node
// Validatore minimo e senza dipendenze per sicurezza/run-*/scoperte.json
// Uso: node valida-scoperte.mjs <percorso-scoperte.json>
import { readFileSync } from "node:fs";

const path = process.argv[2];
if (!path) {
  console.error("Uso: node valida-scoperte.mjs <percorso-scoperte.json>");
  process.exit(2);
}

let data;
try {
  data = JSON.parse(readFileSync(path, "utf8"));
} catch (err) {
  console.error(`Errore: file non leggibile o JSON non valido (${err.message})`);
  process.exit(1);
}

const errori = [];
const ESITI = new Set(["confermata", "da_validare", "scartata"]);
const GRAVITA = new Set(["critica", "alta", "media", "bassa", "informativa"]);
const FONTI = new Set(["whitebox", "blackbox"]);

for (const campo of ["run", "profilo", "fonte", "scoperte"]) {
  if (!(campo in data)) errori.push(`manca il campo di primo livello "${campo}"`);
}
if (data.fonte !== undefined && !FONTI.has(data.fonte)) {
  errori.push(`fonte non valida: "${data.fonte}" (attese: whitebox, blackbox)`);
}
if (!Array.isArray(data.scoperte)) {
  errori.push('"scoperte" deve essere un array');
} else {
  const idVisti = new Set();
  data.scoperte.forEach((s, i) => {
    const dove = `scoperte[${i}]`;
    for (const campo of [
      "id", "esito", "soggetto", "controllo_aggirato", "evidenza",
      "cacciatore", "verificatore",
    ]) {
      if (!s[campo]) errori.push(`${dove}: manca o è vuoto "${campo}"`);
    }
    if (s.id) {
      if (idVisti.has(s.id)) errori.push(`${dove}: id duplicato "${s.id}"`);
      idVisti.add(s.id);
    }
    if (s.esito && !ESITI.has(s.esito)) {
      errori.push(`${dove}: esito non valido "${s.esito}"`);
    }
    if (s.esito === "confermata") {
      if (!s.gravita) {
        errori.push(`${dove}: esito "confermata" ma manca "gravita"`);
      } else if (!GRAVITA.has(s.gravita)) {
        errori.push(`${dove}: gravità non valida "${s.gravita}"`);
      }
      if (!s.correzione_minima) {
        errori.push(`${dove}: esito "confermata" ma manca "correzione_minima"`);
      }
    } else if (s.gravita) {
      errori.push(`${dove}: esito "${s.esito}" non dovrebbe avere "gravita" valorizzata`);
    }
  });
}

if (errori.length) {
  console.error(`${errori.length} problema/i in ${path}:`);
  for (const e of errori) console.error(`- ${e}`);
  process.exit(1);
}

console.log(`OK: ${data.scoperte.length} scoperte, schema rispettato.`);
