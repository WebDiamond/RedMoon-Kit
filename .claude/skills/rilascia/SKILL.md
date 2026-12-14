---
name: rilascia
description: Pubblica il progetto online o sugli store, solo su richiesta esplicita dell'utente ("pubblica", "rilascia"). Se il progetto è configurato con /configura-deploy avvia il flusso approvato (web) e ricorda l'approvazione su expo.dev (mobile); per il gioco avvia il flusso verso il web o il ramo beta di Steam; altrimenti segue le procedure manuali firebase-release, eas-release e steam-release. Non si avvia da sola.
disable-model-invocation: true
argument-hint: "[web | mobile | tutto]"
---

# Rilascio

Cosa rilasciare: $ARGUMENTS

1. Riepiloga all'utente cosa andrebbe online: commit attuale di `main`, Story
   unite dall'ultimo rilascio (`docs/piano.md`), destinazioni. Attendi un sì
   esplicito.

## Progetto configurato con /configura-deploy ("unione + approvazione")

Lo capisci da `.github/workflows/pubblica-web.yml` (o `pubblica-gioco.yml`),
`app/mobile/.eas/workflows/pubblica.yml` e dalle Decisioni di `CLAUDE.md`.

2. **Web**: `gh workflow run pubblica-web.yml --ref main`; poi
   `gh run list --workflow pubblica-web.yml --limit 1` per l'id e
   `gh run watch <id>`. A fine flusso apri l'indirizzo pubblico (e
   `/api/health` se c'è un backend) e verifica che rispondano. Se fallisce,
   riporta la causa dalle ultime righe di `gh run view <id> --log-failed`,
   senza copiare segreti.
   **Gioco** (`.github/workflows/pubblica-gioco.yml`): `gh workflow run
   pubblica-gioco.yml --ref main -f destinazione=web|steam|tutto` secondo
   ciò che l'utente chiede ("pubblica web", "pubblica steam"). Per Steam, a
   fine flusso ricorda all'utente di provare la build dal ramo beta (client
   Steam → Proprietà → Beta) e di portarla su `default` da Steamworks quando
   vuole renderla pubblica. Se il caricamento fallisce per l'accesso o
   "License expired", serve un nuovo `config.vdf` (guida, sezione 8.4).
3. **Mobile**: nessun comando. Ricorda all'utente di approvare il flusso
   "Pubblica app" su expo.dev (progetto → Workflows). Dopo l'approvazione
   Expo compila e invia a TestFlight e al test interno di Play, oppure
   pubblica un aggiornamento immediato se il codice nativo non è cambiato.
   La pubblicazione al pubblico resta dalle console degli store.

## Progetto non configurato

Proponi `/configura-deploy`. Se l'utente vuole pubblicare subito a mano:
- stack Firebase → `firebase-release`;
- gioco su Steam → `steam-release` (§6.B, steamcmd dal PC dell'utente);
- app mobile → `eas-release` e `mobile-store-compliance`;
- stack Express + Supabase → la procedura nelle Decisioni di `CLAUDE.md`;
  se manca, fai scegliere all'utente prima di toccare qualcosa.

## Sempre

4. Annota il rilascio in `docs/piano.md` (sezione Rilasci).
