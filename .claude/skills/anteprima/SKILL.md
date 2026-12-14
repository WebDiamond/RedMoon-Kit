---
name: anteprima
description: Avvia l'applicazione in locale secondo il profilo di stack (emulatori Firebase o Supabase locale, backend, web, Expo) e dà all'utente la tabella degli indirizzi da aprire; la ferma quando ha finito. Usala quando l'utente vuole vedere o provare l'app.
---

# Anteprima

Segui la skill `local-preview` e la sezione "Anteprima in locale" del
profilo di stack attivo.

1. Controlla i prerequisiti (Node.js, Java per Firebase, Docker Desktop
   acceso per Supabase) e dì chiaramente cosa manca.
2. Se mancano i `.env` locali, creali senza mostrarne i valori (per Supabase
   locale: `node scripts/env-supabase-locale.mjs`).
3. Avvia i servizi in background, aspetta che rispondano, poi dai la tabella
   "cosa aprire" e, per l'app mobile, ricorda Expo Go e la stessa Wi-Fi.
4. Se qualcosa non parte, mostra le ultime righe dell'errore e la causa probabile.
5. Quando l'utente dice che ha finito, ferma i processi avviati
   (`npx supabase stop` per Supabase).
