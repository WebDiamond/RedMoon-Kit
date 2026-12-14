---
name: local-preview
description: Avviare l'applicazione in locale sul PC dell'utente per provarla - emulatori Firebase, Supabase locale con Docker, server Express, Vite, Expo per il telefono - con porte, ordine di avvio, dati di prova e problemi tipici su Windows. Usala per /anteprima e per verificare a mano una Story.
---

# Anteprima in locale

Avvia ogni servizio come **processo in background** (o in una finestra di
terminale separata, se l'utente preferisce) e alla fine dai all'utente una
tabella "cosa aprire" con gli indirizzi. Quando l'utente ha finito, ferma
tutto ciò che hai avviato.

## 1. Stack Firebase

Requisiti sul PC: Node.js 22, `npm i -g firebase-tools`, **Java JDK 21** (serve
agli emulatori di Firestore e Storage). Nessun account e nessun piano Blaze:
gli emulatori lavorano su un progetto finto `demo-<nome>`.

```bash
npm --prefix app/backend run build
firebase emulators:start --project demo-<nome> --import ./.emulator-data --export-on-exit
npm --prefix app/frontend run dev            # web: VITE_USE_EMULATOR=true in app/frontend/.env.local
cd app/mobile && npx expo start              # mobile
```

| Cosa | Indirizzo |
|---|---|
| App web (Vite) | http://localhost:5173 |
| Interfaccia degli emulatori (utenti, dati, file) | http://localhost:4000 |
| Functions | http://localhost:5001/demo-<nome>/<regione>/<funzione> |
| Firestore / Auth / Storage | porte 8080 / 9099 / 9199 |
| Expo (telefono) | codice QR nel terminale, Expo Go sulla stessa rete Wi-Fi |

Dati di prova: script `npm --prefix app/backend run seed` se esiste, contro
gli emulatori (mai contro un progetto reale).

## 2. Stack Express + Supabase

Requisiti sul PC: Node.js 22 e **Docker Desktop acceso** (Supabase locale
gira in container). Nessun progetto Supabase online necessario.

```bash
npx supabase start               # prima volta: scarica le immagini, qualche minuto
npx supabase db reset            # applica supabase/migrations e supabase/seed.sql
npx supabase status -o env       # URL e chiavi LOCALI da copiare nei .env di sviluppo
npm --prefix app/backend run dev
npm --prefix app/frontend run dev
cd app/mobile && npx expo start
```

Le chiavi stampate da `supabase status` sono **solo locali**: si scrivono in
`app/backend/.env`, `app/frontend/.env.local`, `app/mobile/.env` (esclusi da
git). Mai copiarle nei file `.env.example`.

| Cosa | Indirizzo |
|---|---|
| App web (Vite) | http://localhost:5173 |
| API Express | http://localhost:3000/api/health |
| Supabase Studio (tabelle, utenti) | http://localhost:54323 |
| API Supabase | http://localhost:54321 |
| Email di prova (registrazione, recupero password) | http://localhost:54324 |
| Expo (telefono) | codice QR nel terminale |

Fine prova: `npx supabase stop` (i dati restano) — `npx supabase stop --no-backup` li azzera.

## 3. App mobile sul telefono

- Telefono e PC sulla stessa rete Wi-Fi; Expo Go installato.
- Sul telefono `localhost` è il telefono stesso: nelle variabili
  `EXPO_PUBLIC_*` usa l'indirizzo IP del PC (`ipconfig` → Indirizzo IPv4).
- Se la rete blocca i collegamenti: `npx expo start --tunnel`.

## 4. Agente nell'applicazione

Avvia l'agente a mano dal comando previsto dal profilo (rotta protetta o
script `npm --prefix app/backend run agent:once`). In locale usa la chiave di
Claude dal file `.env` del backend **solo se l'utente l'ha messa**; altrimenti
l'agente gira con il modello finto dei test e lo dici.

## 5. Problemi tipici su Windows

| Problema | Soluzione |
|---|---|
| Porta già in uso | `netstat -ano | findstr :5173` e chiudi il processo, oppure cambia porta |
| Emulatori: "Could not spawn java" | installa JDK 21 e riapri il terminale |
| `supabase start`: Docker non raggiungibile | apri Docker Desktop e attendi "Engine running" |
| Il telefono non si collega | firewall di Windows: consenti Node.js sulle reti private, oppure `--tunnel` |
