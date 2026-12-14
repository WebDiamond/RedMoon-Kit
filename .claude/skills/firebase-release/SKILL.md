---
name: firebase-release
description: Pubblicare online un progetto con stack Firebase (Hosting, Cloud Functions, regole Firestore e Storage), solo su richiesta esplicita dell'utente - prerequisiti, build, deploy delle sole parti cambiate, verifica, tag di rilascio, annullamento. Usala per /rilascia con stack Firebase.
disable-model-invocation: true
---

# Rilascio su Firebase

## 0. Quando

Solo se l'utente lo chiede in questa conversazione ("pubblica", "metti
online"). Ripeti cosa stai per pubblicare e su quale progetto, e attendi un sì.

## 1. Prerequisiti (dell'utente, una volta)

- Progetto Firebase reale e piano **Blaze** (le Cloud Functions lo richiedono).
- `firebase login` fatto dall'utente sul suo PC; `.firebaserc` con l'id del
  progetto (alias `default`, ed eventualmente `staging`).
- Segreti delle Functions impostati dall'utente:
  `firebase functions:secrets:set NOME` (per esempio `ANTHROPIC_API_KEY` nei
  profili "+ agente"). Tu non leggi né scrivi i valori.

## 2. Preparazione

```bash
git switch main && git pull
git status            # deve essere pulito
npm --prefix app/backend ci && npm --prefix app/backend test && npm --prefix app/backend run build
npm --prefix app/frontend ci && npm --prefix app/frontend run build
```

Se un passo fallisce: niente rilascio, si apre una Story di correzione.

## 3. Cosa pubblicare

Confronta con l'ultimo tag `release-*`:

```bash
git diff --name-only $(git describe --tags --abbrev=0 --match "release-*" 2>/dev/null || git rev-list --max-parents=0 HEAD) HEAD
```

| File cambiati | Destinazione |
|---|---|
| `app/frontend/**` | `hosting` |
| `app/backend/**` | `functions` |
| `firestore.rules`, `firestore.indexes.json` | `firestore` |
| `storage.rules` | `storage` |

Se esiste l'alias `staging`, pubblica prima lì, fai provare l'utente, poi
produzione con lo stesso commit.

```bash
firebase deploy --only hosting,functions --project <alias> -m "release <sha>"
```

## 4. Verifica e chiusura

- Apri l'indirizzo dell'Hosting: deve rispondere 200; `/api/health` (se c'è) 200.
- Tag: `git tag release-AAAAMMGG-HHMM && git push origin --tags`.
- `docs/piano.md` → sezione Rilasci: data, commit, destinazioni, indirizzo.

## 5. Se qualcosa va storto

- Deploy fallito: riporta le ultime righe dell'errore senza segreti; non
  riprovare più di una volta senza modifiche.
- Sito rotto dopo il rilascio: proponi all'utente il ritorno alla versione
  precedente dalla console Firebase (Hosting → Cronologia dei rilasci →
  Ripristina); per le Functions, nuovo rilascio del tag precedente.
