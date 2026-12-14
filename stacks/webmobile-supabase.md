# Profilo `webmobile-supabase`

**Web + mobile — React + Vite e Expo, backend Express con Supabase**

Cosa si costruisce: applicazione web e applicazione mobile con un solo backend.
Competenze (le uniche che il pianificatore può usare): `backend`, `frontend`, `mobile`.

## Struttura

```
/
├── app/
│   ├── frontend/        # React + Vite + TypeScript
│   ├── mobile/          # Expo + Expo Router + TypeScript
│   └── backend/         # Express + TypeScript (Node.js 22)
├── supabase/            # config.toml, migrations/, seed.sql
├── docs/requisiti.md, docs/piano.md
└── CLAUDE.md, .mcp.json, .claude/, stacks/   # kit: solo locale, esclusi con .gitignore
```

## Perimetri

| Competenza | Può modificare |
|---|---|
| backend | `app/backend/**`, `supabase/**` |
| frontend | `app/frontend/**` |
| mobile | `app/mobile/**` |

## Skill da leggere per prime

Tutte le skill in `.claude/skills/` restano disponibili; queste sono il punto di partenza.

| Competenza | Skill |
|---|---|
| backend | express-supabase-backend, security-express-supabase, postgres-patterns, database-migrations, supabase-dev-pattern, typescript-patterns, api-design, error-handling |
| frontend | reactjs-web, security-reactjs-web, supabase-web, react-patterns, react-testing, frontend-a11y, e2e-testing |
| mobile | expo-mobile, security-expo-mobile, mobile-store-compliance, supabase-mobile, react-native-patterns |
| tutti | git-workflow, local-preview; di dominio quando servono: custom-app, saas-gestionale, data-charts, maps-geolocation, marketplace-escrow, ocr-document-intake, svg-assets… |

## Story di fondazione (prime del piano)

**Backend (Express + Supabase)**:
- `npx supabase init` nella radice (crea `supabase/config.toml`, non interattivo);
- `app/backend` scritto a mano secondo `express-supabase-backend`: `package.json` (script `dev`, `lint`, `test`, `build`, `start`), `tsconfig.json`, `src/app.ts`, `src/server.ts` (porta 3000), `GET /api/health`, avvio anche senza configurazione;
- prima migrazione in `supabase/migrations/` con la tabella `profiles` (ruoli) e RLS attiva; `npx supabase db reset` deve riuscire.

**Frontend web**:
- `npm create vite@latest app/frontend -- --template react-ts --no-interactive`
- poi Vitest + Testing Library, script `lint`, `test`, `build`; client Supabase per l'accesso (`supabase-web`) e chiamate all'API Express (`VITE_API_URL`); pagina "Configurazione mancante"; `window.__APP_READY__ = true`.

**App mobile**:
- `npx create-expo-app@latest app/mobile --template default --yes --no-agents-md`
- poi `app.config.ts`, jest-expo + Testing Library, script `lint`, `test`, `typecheck`; Supabase per l'accesso (`supabase-mobile`) e chiamate all'API Express (`EXPO_PUBLIC_API_URL`).

## Variabili d'ambiente (solo nomi; i valori stanno nei `.env` locali esclusi da git)

| File | Variabili |
|---|---|
| `app/backend/.env.example` | `PORT=3000`, `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| `app/frontend/.env.example` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL=http://localhost:3000` |
| `app/mobile/.env.example` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL=http://<IP del PC>:3000` |

## Anteprima in locale (skill `local-preview`)

| Cosa | Comando | Dove si apre |
|---|---|---|
| Supabase locale (Docker Desktop acceso) | `npx supabase start` e `npx supabase db reset` | Studio http://localhost:54323 — email di prova http://localhost:54324 |
| API Express | `npm --prefix app/backend run dev` | http://localhost:3000/api/health |
| App web | `npm --prefix app/frontend run dev` | http://localhost:5173 |
| App mobile | `cd app/mobile && npx expo start` | codice QR con Expo Go (stessa Wi-Fi) |

## Controlli del revisore

- Backend: `npm ci`, `lint`, `test`, `build` in `app/backend`; `npx supabase db reset` riesce da zero; RLS su ogni tabella nuova
- Frontend: `npm ci`, `lint`, `test`, `build` in `app/frontend`; la build si apre senza errori nella console
- Mobile: `npm ci`, `lint`, `test`, `typecheck`, `npx expo export --platform ios --platform android` in `app/mobile`; checklist di `mobile-store-compliance`
- Percorsi critici dell'app web: test end-to-end con Playwright (`app/frontend/e2e`, subagente `e2e-runner`) contro l'anteprima locale
- Revisori specializzati in parallelo secondo i file cambiati (skill `pr-review`, §5): `typescript-reviewer`, `react-reviewer`, `database-reviewer`, `security-reviewer`, `silent-failure-hunter`, `pr-test-analyzer`
- Sempre: nessun segreto nel diff, perimetro rispettato, criteri di accettazione coperti; gli hook del kit bloccano commit su main e segreti e controllano i tipi a fine turno

## Rilascio

- Configurazione una tantum: `/configura-deploy` (modo "unione + approvazione"). A ogni unione su `main` solo verifica automatica; online quando l'utente scrive "pubblica" (`/rilascia`) o approva su expo.dev.
- Web: flusso GitHub Actions `pubblica-web.yml`: migrazioni sul progetto Supabase online (`supabase db push --remote`), poi backend Express e sito statico su Render tramite deploy hook (Auto-Deploy disattivato). Altro hosting (server proprio con `docker-containers`/`aws-ec2-deploy`, altri servizi Node) solo se l'utente lo sceglie: va scritto in "Decisioni" di `CLAUDE.md`.
- App mobile: Expo Workflows `app/mobile/.eas/workflows/pubblica.yml` con approvazione su expo.dev (build e invio a TestFlight e al test interno di Play, oppure aggiornamento immediato). Alternativa manuale: skill `eas-release`; regole in `mobile-store-compliance`; pubblicazione al pubblico dall'utente.
