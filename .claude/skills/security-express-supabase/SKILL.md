---
name: security-express-supabase
description: >
  Sicurezza dello stack Express + Supabase nel progetto: Row Level
  Security, uso delle chiavi (anon/publishable e service_role/secret), verifica
  dei token, autorizzazione per ruolo, SQL injection, CORS, limiti di uso,
  upload su Storage, segreti e log. Usala scrivendo o revisionando backend,
  migrazioni e policy quando lo stack è Express + Supabase.
---

# Sicurezza: Express + Supabase

## Controlli che bloccano una PR

1. **RLS spenta**: una tabella nello schema `public` senza
   `alter table ... enable row level security` è leggibile e scrivibile da
   chiunque abbia la chiave pubblica. Ogni migrazione che crea una tabella la
   attiva nello stesso file.
2. **Policy troppo larghe**: `using (true)` o `with check (true)` su dati non
   pubblici; policy `for all` dove serviva solo `select`; `update` senza
   `with check` (l'utente potrebbe cambiare il proprietario della riga).
3. **Chiave service_role fuori dal backend**: non compare in `app/frontend`,
   `app/mobile`, variabili `VITE_*` o `EXPO_PUBLIC_*`, test, log, file committati.
4. **Client amministrativo usato per dati dell'utente** senza controllo del
   ruolo: il client con service_role salta le RLS, quindi il codice deve aver
   già verificato chi chiama e cosa può fare.
5. **Token non verificato**: rotte dei dati senza `requireAuth`; decodifica del
   JWT senza verifica; ruolo letto da `user_metadata` o dal body.
6. **SQL concatenato** con input dell'utente (anche dentro `.rpc()` o filtri
   `.or()` costruiti a mano): usa parametri e valori validati da Zod.
7. **Migrazione modificata** dopo essere arrivata su `main`.
8. **Funzioni SQL `security definer`** senza `set search_path = ''` e senza un
   controllo esplicito di `auth.uid()` al loro interno.

## Regole di scrittura

- Chiave pubblica (anon/publishable) nel client, chiave segreta
  (service_role/secret) solo nel processo del backend, da variabile d'ambiente.
- Ruoli applicativi in una tabella `profiles` con RLS: l'utente legge la propria
  riga, solo il backend (dopo verifica del ruolo admin) la modifica.
- Disattivare un utente: flag `active = false` controllato dal middleware, oltre
  all'eventuale blocco in Supabase Auth.
- CORS con elenco di origini; `helmet`; limite di dimensione del body; limite di
  richieste per IP e per utente sulle rotte sensibili (login, invii, upload).
- Storage: bucket privati, policy per cartella dell'utente (`(storage.foldername(name))[1] = auth.uid()::text`),
  controllo di tipo reale e dimensione del file nel backend, URL firmati a breve
  scadenza per il download.
- Errori al client senza dettagli interni; nei log mai token, chiavi o dati
  personali completi.
- Cancellazioni: preferisci la cancellazione logica; le eliminazioni definitive
  passano dal backend con controllo del ruolo e registro dell'operazione.

## Domande per la revisione

- Per ogni tabella toccata: chi può leggere, inserire, modificare, cancellare?
  Le policy lo dicono davvero, anche chiamando Supabase direttamente dal browser
  con la chiave pubblica e un utente qualsiasi?
- Un utente può, cambiando un id nella richiesta, vedere o modificare dati di un altro?
- Cosa succede con un utente disattivato che ha ancora un token valido?
