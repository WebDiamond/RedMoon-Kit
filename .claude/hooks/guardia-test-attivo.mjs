#!/usr/bin/env node
// Hook PreToolUse su Bash: durante un test attivo, le richieste di rete
// verso l'esterno devono passare SOLO da guardia-richieste.mjs (che impone
// host confermato, budget, pausa e log). Blocca i modi più comuni per
// bypassarlo. Non è un sandbox perfetto: è una rete di sicurezza in più
// oltre alle istruzioni della skill, sullo stesso principio di
// guard-git.mjs nel resto del kit.
import { readFileSync } from "node:fs";

let input = "";
try {
  input = readFileSync(0, "utf8");
} catch {
  process.exit(0);
}

let payload;
try {
  payload = JSON.parse(input);
} catch {
  process.exit(0);
}

const comando = payload?.tool_input?.command || "";
if (!comando) process.exit(0);

// Se il comando invoca lo script-guardia, è ammesso senza altri controlli.
if (/guardia-richieste\.mjs/.test(comando)) process.exit(0);

const PATTERN_RETE = [
  /\bcurl\b/i,
  /\bwget\b/i,
  /\bhttpie\b/i,
  /\bhttp\s+(get|post|put|delete)\b/i,
  /\bnc\b.*-z/i,
  /\btelnet\b/i,
  /requests\.(get|post|put|delete|head|options)\s*\(/i,
  /axios\.(get|post|put|delete|head|options)\s*\(/i,
  /fetch\s*\(\s*['"`]https?:/i,
  /urllib\.request/i,
  /http\.request\s*\(/i,
  /https\.request\s*\(/i,
];

const trovato = PATTERN_RETE.find((re) => re.test(comando));
if (trovato) {
  console.error(
    "Bloccato dall'hook guardia-test-attivo: questo comando sembra fare " +
      "una richiesta di rete diretta, fuori da guardia-richieste.mjs. " +
      "Durante un /test-attivo (o una verifica di una sua scoperta), ogni " +
      "richiesta verso l'indirizzo pubblico deve passare da " +
      "`.claude/skills/test-attivo/guardia-richieste.mjs` (init/get/certificato): " +
      "è l'unico punto che controlla host confermato, budget e pausa minima. " +
      "Se questo comando non è una richiesta verso il bersaglio dell'audit " +
      "(es. `npm install`, `git`, un comando locale), ignora pure questo blocco " +
      "e riformulalo in un modo che non assomigli a una chiamata di rete diretta."
  );
  process.exit(2); // blocca lo strumento
}

process.exit(0);
