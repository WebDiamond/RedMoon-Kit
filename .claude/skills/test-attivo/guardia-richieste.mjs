#!/usr/bin/env node
// Unico modo ammesso per /test-attivo di contattare un indirizzo pubblico.
// Impone nel codice (non solo a parole) i limiti della skill test-attivo:
// solo l'host confermato, solo GET/HEAD/OPTIONS, un budget di richieste con
// pausa minima tra una e l'altra, e un log di tutto quello che è partito.
//
// Uso:
//   node guardia-richieste.mjs init <host-confermato> <cartella-run> [budget]
//   node guardia-richieste.mjs get <url> <cartella-run>
//   node guardia-richieste.mjs certificato <host> <cartella-run>
//
// "cartella-run" è la cartella del run corrente, es. sicurezza/run-2026-12-02-1
// Dentro ci scrive stato.json (host confermato, budget residuo, ultima
// richiesta) e richieste.log (una riga per richiesta).

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import tls from "node:tls";

const PAUSA_MINIMA_MS = 1500;
const BUDGET_PREDEFINITO = 20;
const METODI_AMMESSI = new Set(["GET", "HEAD", "OPTIONS"]);

function statoPath(cartellaRun) {
  return join(cartellaRun, "stato-guardia.json");
}
function logPath(cartellaRun) {
  return join(cartellaRun, "richieste.log");
}

function leggiStato(cartellaRun) {
  const p = statoPath(cartellaRun);
  if (!existsSync(p)) {
    throw new Error(
      `Nessuno stato in ${p}. Lancia prima "init <host> <cartella-run>".`
    );
  }
  return JSON.parse(readFileSync(p, "utf8"));
}

function scriviStato(cartellaRun, stato) {
  writeFileSync(statoPath(cartellaRun), JSON.stringify(stato, null, 2));
}

function registraLog(cartellaRun, riga) {
  appendFileSync(logPath(cartellaRun), `${new Date().toISOString()} ${riga}\n`);
}

async function aspettaPausa(stato) {
  const trascorso = Date.now() - (stato.ultimaRichiestaMs || 0);
  const resto = PAUSA_MINIMA_MS - trascorso;
  if (resto > 0) await new Promise((r) => setTimeout(r, resto));
}

function controllaHost(urlStr, hostConfermato) {
  const u = new URL(urlStr);
  if (u.hostname !== hostConfermato) {
    throw new Error(
      `Rifiutato: "${u.hostname}" non è l'host confermato per questo run ("${hostConfermato}"). ` +
        `Un nuovo host richiede un nuovo "init" con una nuova conferma esplicita dell'utente.`
    );
  }
  return u;
}

async function comandoInit(args) {
  const [host, cartellaRun, budgetArg] = args;
  if (!host || !cartellaRun) {
    throw new Error("Uso: init <host-confermato> <cartella-run> [budget]");
  }
  mkdirSync(cartellaRun, { recursive: true });
  const budget = budgetArg ? parseInt(budgetArg, 10) : BUDGET_PREDEFINITO;
  if (!Number.isInteger(budget) || budget <= 0 || budget > 100) {
    throw new Error("Il budget deve essere un intero tra 1 e 100.");
  }
  const stato = {
    hostConfermato: host,
    budgetResiduo: budget,
    budgetIniziale: budget,
    ultimaRichiestaMs: 0,
  };
  scriviStato(cartellaRun, stato);
  registraLog(cartellaRun, `INIT host=${host} budget=${budget}`);
  console.log(
    `Pronto: host "${host}", budget ${budget} richieste, pausa minima ${PAUSA_MINIMA_MS}ms tra una e l'altra.`
  );
}

async function comandoGet(args) {
  const [urlStr, cartellaRun, metodoArg] = args;
  if (!urlStr || !cartellaRun) {
    throw new Error("Uso: get <url> <cartella-run> [metodo: GET|HEAD|OPTIONS]");
  }
  const metodo = (metodoArg || "GET").toUpperCase();
  if (!METODI_AMMESSI.has(metodo)) {
    throw new Error(
      `Metodo "${metodo}" non ammesso: solo ${[...METODI_AMMESSI].join(", ")}. ` +
        `Nessuna richiesta che scrive dati passa da questo script.`
    );
  }
  const stato = leggiStato(cartellaRun);
  const u = controllaHost(urlStr, stato.hostConfermato);
  if (stato.budgetResiduo <= 0) {
    throw new Error(
      `Budget esaurito per questo run (${stato.budgetIniziale} richieste). ` +
        `Se serve continuare, è una nuova conferma dell'utente e un nuovo "init".`
    );
  }
  await aspettaPausa(stato);

  const inizio = Date.now();
  let risposta, errore;
  try {
    risposta = await fetch(u, { method: metodo, redirect: "manual" });
  } catch (err) {
    errore = err;
  }
  const durataMs = Date.now() - inizio;

  stato.budgetResiduo -= 1;
  stato.ultimaRichiestaMs = Date.now();
  scriviStato(cartellaRun, stato);

  if (errore) {
    registraLog(cartellaRun, `${metodo} ${u} ERRORE=${errore.message} residuo=${stato.budgetResiduo}`);
    throw errore;
  }

  const intestazioni = Object.fromEntries(risposta.headers.entries());
  const corpo = await risposta.text();
  const corpoTroncato = corpo.length > 2000 ? `${corpo.slice(0, 2000)}…(troncato)` : corpo;

  registraLog(
    cartellaRun,
    `${metodo} ${u} -> ${risposta.status} (${durataMs}ms, ${corpo.length} byte, residuo=${stato.budgetResiduo})`
  );

  console.log(
    JSON.stringify(
      {
        metodo,
        url: u.toString(),
        stato: risposta.status,
        redirect: risposta.headers.get("location") || null,
        intestazioni,
        corpo: corpoTroncato,
        budgetResiduo: stato.budgetResiduo,
      },
      null,
      2
    )
  );
}

async function comandoCertificato(args) {
  const [host, cartellaRun] = args;
  if (!host || !cartellaRun) {
    throw new Error("Uso: certificato <host> <cartella-run>");
  }
  const stato = leggiStato(cartellaRun);
  if (host !== stato.hostConfermato) {
    throw new Error(`Rifiutato: "${host}" non è l'host confermato per questo run.`);
  }
  if (stato.budgetResiduo <= 0) {
    throw new Error("Budget esaurito per questo run.");
  }
  await aspettaPausa(stato);

  const info = await new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port: 443, servername: host }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve({
        soggetto: cert.subject,
        emittente: cert.issuer,
        validoDa: cert.valid_from,
        validoFino: cert.valid_to,
        protocollo: socket.getProtocol(),
      });
    });
    socket.on("error", reject);
  });

  stato.budgetResiduo -= 1;
  stato.ultimaRichiestaMs = Date.now();
  scriviStato(cartellaRun, stato);
  registraLog(cartellaRun, `CERTIFICATO ${host} -> scade ${info.validoFino} residuo=${stato.budgetResiduo}`);

  console.log(JSON.stringify(info, null, 2));
}

async function main() {
  const [comando, ...args] = process.argv.slice(2);
  try {
    if (comando === "init") await comandoInit(args);
    else if (comando === "get") await comandoGet(args);
    else if (comando === "certificato") await comandoCertificato(args);
    else {
      console.error(
        "Comandi: init <host> <cartella-run> [budget] | get <url> <cartella-run> [metodo] | certificato <host> <cartella-run>"
      );
      process.exit(2);
    }
  } catch (err) {
    console.error(`Errore: ${err.message}`);
    process.exit(1);
  }
}

main();
