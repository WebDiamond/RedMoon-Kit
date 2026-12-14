---
name: audit-sicurezza
description: Audit di sicurezza del codice del progetto (whitebox) in tre fasi - ricognizione e caccia, verifica, report - ispirato a cloudflare/security-audit-skill. Per un test attivo contro il sito pubblicato usa la skill "test-attivo" (blackbox). Usalo su richiesta esplicita ("fai un audit di sicurezza", "controlla la sicurezza prima di pubblicare"). Non si avvia da solo.
disable-model-invocation: true
argument-hint: "[rapido | standard | approfondito] [area]"
---

> Se esiste `.claude/skills/progetto/SKILL.md` (regole di questo progetto),
> leggila prima di iniziare: vale più di questa skill generica.

# Audit di sicurezza

Profilo e area richiesti: $ARGUMENTS (profilo predefinito: `standard`; area
predefinita: tutto il codice del repository).

## Cosa fa e cosa no

Audit del **codice sorgente**, in sola lettura: non contatta mai un
indirizzo reale. Per un test contro il sito pubblicato già online (anche in
produzione) c'è la skill separata `test-attivo`, pensata apposta per
quello, con le sue regole e i suoi limiti — questa skill non manda mai
richieste di rete.

## Quando si usa

Solo su richiesta esplicita dell'utente, in qualsiasi momento (anche dopo
un rilascio, se il progetto usa redmoon-kit).

## Principi

Una scoperta è confermata solo se: c'è un soggetto meno fidato che compie
un'azione accettata dal sistema; un controllo previsto viene aggirato
attraversando un confine reale (tra utenti, ruoli, tenant, o tra l'agente
AI e il resto del sistema); l'effetto è concreto, visibile nel codice; un
secondo subagente indipendente l'ha ricontrollata. Non sono scoperte:
scostamenti da checklist senza confine violato, ipotesi sul comportamento
di servizi esterni non visibili nel codice, impatti solo su chi attacca.

Gravità solo alle scoperte confermate: **critica** (esecuzione di codice
non autenticata, accesso completo ai dati, furto di un account qualsiasi),
**alta** (bypass completo di un controllo esplicito con conseguenze reali),
**media** (violazione reale ma limitata), **bassa** (divulgazione di
informazioni non segrete), **informativa** (osservazione minima). Le voci
`da validare` non hanno gravità. La correzione proposta è la più piccola
che applica la regola nel punto giusto.

## Profili

- **rapido**: caccia su un'unica area (quella indicata, o la più sensibile
  se non specificata).
- **standard** (predefinito): caccia su tutte le aree del progetto, una
  verifica per scoperta.
- **approfondito**: come `standard`, più una seconda verifica indipendente
  sulle scoperte critiche/alte prima del report.

## Cartella di lavoro

`sicurezza/run-<AAAA-MM-GG>-<N>/` alla radice del repository (`<N>` il
primo libero). Aggiungila al `.gitignore` del progetto (vedi `LEGGIMI.md`
del kit): può contenere dettagli di una falla non ancora corretta. Resta
tracciato solo `sicurezza/storico.md`, con una riga per run (data, profilo,
scoperte per gravità).

## Fase 1 — Ricognizione e caccia

Leggi tu (sessione principale): struttura del progetto, rotte/API, schema
dati e regole di accesso (RLS Supabase o regole Firestore), strumenti
dell'agente AI se presente, autenticazione, upload, pagamenti, dipendenze.
Annota in `architettura.md` i confini di fiducia (utente anonimo → utente
autenticato → proprietario della risorsa → ruolo admin → agente AI →
servizio esterno) e dividi il progetto in 3-6 aree (es. autenticazione,
API dati, agente AI, pagamenti/upload, frontend).

Per ogni area (una sola nel profilo `rapido`), lancia **in parallelo** un
subagente `cacciatore-sicurezza`, passandogli: percorso dell'area, confini
di fiducia pertinenti, profilo di stack del progetto se c'è. Ogni cacciatore
cerca secondo le classi di controllo più sotto e scrive i candidati in
`sicurezza/run-.../cacciatori/<area>.json`.

## Fase 2 — Verifica

Per ogni candidato unico (stesso file, stessa riga, stesso tipo), lancia un
subagente `verificatore-sicurezza` che non l'ha trovato: controlla se il
confine è reale, se il controllo manca davvero (e non è altrove, come un
middleware o una policy), se l'effetto è concreto. Esito:
`confermata` / `da validare` / `scartata`, con il motivo. Nel profilo
`approfondito`, le scoperte `confermata` con gravità critica o alta passano
a un secondo verificatore indipendente prima del report.

Raccogli tutto in `scoperte.json` secondo `schema-scoperte.json`
(`"fonte": "whitebox"`) e controllalo con
`node .claude/skills/audit-sicurezza/valida-scoperte.mjs sicurezza/run-.../scoperte.json`;
correggi prima di proseguire se segnala errori.

## Fase 3 — Report

Se nella stessa cartella `sicurezza/run-.../` esiste anche uno
`scoperte.json` con `"fonte": "blackbox"` (prodotto da `/test-attivo` nello
stesso run), includilo nel report; altrimenti riporta solo il whitebox e
proponi all'utente, in una riga, di lanciare anche `/test-attivo` se il
progetto ha già un indirizzo pubblico online — non lo avvii da solo.

Scrivi un unico `REPORT.md` nella cartella del run, con queste sezioni:

1. **Riassunto**: quante scoperte per gravità, una frase per ciascuna
   critica/alta in parole semplici, prossimo passo consigliato (una Story
   per ciascuna, o subito con `/prossima` se urgente).
2. **Scoperte dal codice (whitebox)**: per ciascuna, `percorso:riga`,
   soggetto meno fidato, controllo aggirato, evidenza, correzione minima
   proposta.
3. **Scoperte dal sito pubblicato (blackbox)**, solo se presenti: stessa
   struttura, con richiesta e risposta al posto di `percorso:riga`.
4. **Da validare**: candidati non confermati (di entrambe le fonti), con il
   motivo, per chi vuole approfondire a mano.

Aggiungi una riga a `sicurezza/storico.md` e riassumi in chat (gravità e
numero, non l'elenco intero), chiedendo se aprire Story di correzione.

## Classi di controllo (cosa cercano i cacciatori)

- **Autenticazione/sessione**: token verificati su ogni rotta protetta,
  password con bcrypt/argon2, scadenza e invalidazione dei token.
- **Autorizzazione**: ogni lettura/scrittura controlla il proprietario o il
  ruolo (RLS/regole Firestore comprese: una policy troppo permissiva è una
  scoperta).
- **Iniezione**: query parametrizzate, niente concatenazione di stringhe
  verso SQL/comandi di sistema, input validato ai confini.
- **Segreti**: nessuna chiave, token o credenziale nel codice o nei log.
- **Dati**: cifratura/accesso minimo ai dati sensibili, niente fuga nei
  messaggi di errore o nei log.
- **Agente AI** (se presente): contenuto esterno trattato come non fidato,
  azioni irreversibili (cancellare, pubblicare, pagare) dietro conferma
  esplicita, strumenti con perimetro minimo.
- **Upload e pagamenti**: tipo e dimensione validati, webhook verificati
  con firma, nessun controllo di saldo senza lock.
- **Dipendenze**: `npm audit` nelle cartelle toccate, versioni note
  vulnerabili.

## Anti-pattern da evitare

Non presentare uno scostamento da checklist come vulnerabilità; non
ipotizzare il comportamento di un servizio esterno non visibile nel codice;
non dare gravità a una voce `da validare`; non scrivere il report prima
della verifica; non mandare mai una richiesta verso un indirizzo reale da
questa skill (è compito di `test-attivo`, non di questa).
