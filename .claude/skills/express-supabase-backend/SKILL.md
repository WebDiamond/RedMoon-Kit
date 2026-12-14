---
name: express-supabase-backend
description: >
  Backend del progetto con lo stack Express + Supabase: server Node.js 22
  + Express + TypeScript in app/backend, PostgreSQL di Supabase con migrazioni
  SQL e policy RLS in supabase/migrations, Supabase Auth (verifica del token,
  ruoli), validazione Zod, errori uniformi, adattatore finto per i test. Usala
  per qualsiasi task di backend quando lo stack del progetto è Express + Supabase.
---

# Backend Express + Supabase

> Skill scritta senza una build di prova: prima di fissare le versioni controlla
> quelle correnti (`npm view express version`, `npm view @supabase/supabase-js version`)
> e, se una firma è cambiata, segui la documentazione della versione installata.

## 1. Struttura

```
app/backend/
  package.json            # script: lint, test, build, start, (seed facoltativo)
  .env.example            # nomi delle variabili, mai valori reali
  src/
    server.ts             # legge PORT e avvia app.listen
    app.ts                # crea l'app Express (esportata per i test)
    config.ts             # variabili d'ambiente validate con Zod
    lib/supabase.ts       # client Supabase (per-richiesta e amministrativo)
    lib/errors.ts         # ApiError, asyncHandler, middleware di errore
    middleware/auth.ts    # requireAuth, requireRole
    features/<nome>/      # routes.ts, service.ts, repository.ts, schema.ts, *.test.ts
supabase/
  migrations/             # YYYYMMDDHHMMSS_descrizione.sql (schema + RLS)
  seed.sql                # dati di esempio facoltativi
```

Un dominio = una cartella sotto `features/`. Le rotte chiamano il service, il
service chiama il repository: solo il repository parla con Supabase.

## 2. Avvio e configurazione

- `PORT` (default 3000). `GET /api/health` risponde sempre 200 `{ "status": "ok" }`.
- Variabili: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (o chiave "publishable"),
  `SUPABASE_SERVICE_ROLE_KEY` (o chiave "secret"), `CORS_ORIGINS`.
- **Senza configurazione il server parte comunque**: `config.ts` non lancia
  eccezioni; le rotte dei dati rispondono 503 `{ "error": "Configurazione mancante" }`.
  Serve all'anteprima locale e ai controlli automatici.
- `helmet`, `cors` con elenco di origini esplicito, `express.json({ limit: "1mb" })`.

## 3. Due client, due usi

```ts
import { createClient } from "@supabase/supabase-js";

/** Client con l'identità dell'utente: le policy RLS si applicano. Uso normale. */
export const userClient = (token: string) =>
  createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

/** Client amministrativo: SALTA le RLS. Solo per operazioni di amministrazione. */
export const adminClient = () =>
  createClient(cfg.SUPABASE_URL, cfg.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
```

- Lettura e scrittura dei dati dell'utente: `userClient(token)`. Così un errore
  nel codice non scavalca le policy.
- `adminClient()` solo dove serve davvero (creare o disattivare utenti, lavori
  pianificati, webhook) e sempre DOPO aver verificato il ruolo di chi chiama.

## 4. Autenticazione e ruoli

```ts
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) throw new ApiError(401, "Accesso richiesto");
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "Sessione non valida");
  req.user = { id: data.user.id, email: data.user.email ?? "", token };
  next();
});
```

- Il ruolo applicativo sta in una tabella `profiles (id uuid primary key references auth.users, role text, active boolean)`,
  letta dal backend. Non fidarti di ruoli inviati dal client né di `user_metadata`
  (modificabile dall'utente).
- `requireRole("admin")` legge il profilo e risponde 403 se il ruolo non basta o
  l'utente è disattivato.
- Creazione utenti da parte di un admin: `adminClient().auth.admin.createUser(...)`
  più la riga in `profiles`, nella stessa operazione di servizio.

## 5. Schema, migrazioni e RLS

Ogni tabella nasce con la RLS attiva e nessuna policy permissiva:

```sql
create table public.pratiche (
  id uuid primary key default gen_random_uuid(),
  assegnato_a uuid references auth.users(id),
  titolo text not null,
  created_at timestamptz not null default now()
);
alter table public.pratiche enable row level security;

create policy "utente legge le proprie pratiche" on public.pratiche
  for select using (assegnato_a = auth.uid());
```

- Un file nuovo per ogni cambio; mai modificare una migrazione già su `main`.
- Indici per le colonne usate nei filtri e negli ordinamenti.
- Vincoli nel database (not null, check, foreign key) oltre che in Zod.
- Operazioni che toccano più tabelle: funzione SQL (`create function ... security invoker`)
  chiamata con `.rpc()`, così restano atomiche.
- Mai SQL costruito concatenando stringhe con input dell'utente.

## 6. Validazione ed errori

- Ogni body, query e parametro passa da uno schema Zod (`schema.ts`).
- `ApiError(status, messaggio)`; il middleware finale risponde
  `{ "error": "..." }` senza stack trace. Gli errori di Supabase si registrano
  nei log (senza token) e diventano 500 generici.
- Liste sempre paginate (`limit` massimo 100, cursore o `range`).

## 7. Supabase in locale

Con Docker Desktop acceso: `npx supabase start` avvia database, Auth,
Storage e Studio sul PC; `npx supabase db reset` applica tutte le migrazioni e
`supabase/seed.sql`. Prima di aprire la pull request di una migrazione,
`db reset` deve riuscire da zero. Chiavi e indirizzi locali:
`npx supabase status -o env` (vanno nei `.env` locali, mai nei `.env.example`).
Dettagli e porte nella skill `local-preview`.

## 8. Test

- Vitest + supertest sull'app esportata da `app.ts`.
- Il repository dipende da un'interfaccia: nei test si usa un'implementazione in
  memoria. **I test non richiedono rete né credenziali.**
- Per ogni endpoint: caso normale, input non valido (400), senza token (401),
  ruolo insufficiente (403).
- Le policy RLS si descrivono nel commento della migrazione con i casi attesi
  (chi legge, chi scrive, chi è escluso): il revisore le verifica leggendo.

## 9. Lavori pianificati e integrazioni

- Un lavoro periodico è una funzione esportata (`runDailyJob()`) richiamabile da
  una rotta protetta `POST /api/jobs/<nome>` (solo admin o segreto condiviso in
  header): l'orario lo decide chi ospita il server (cron, scheduler).
- Servizi esterni dietro un adattatore con versione finta per i test; chiavi
  solo in variabili d'ambiente.
