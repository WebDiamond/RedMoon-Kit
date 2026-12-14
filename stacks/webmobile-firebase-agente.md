# Profilo `webmobile-firebase-agente`

**Web + mobile — React + Vite e Expo, backend Firebase + agente AI**

Cosa si costruisce: applicazione web e applicazione mobile con un solo backend, con un agente AI che lavora dentro l'applicazione.
Competenze (le uniche che il pianificatore può usare): `backend`, `frontend`, `mobile`, `agente`.

## Struttura

```
/
├── app/
│   ├── frontend/        # React + Vite + TypeScript
│   ├── mobile/          # Expo + Expo Router + TypeScript
│   └── backend/         # Cloud Functions v2 (Node.js 22 + TypeScript)
│       └── src/agent/   # agente AI dell'applicazione
├── firebase.json, .firebaserc
├── firestore.rules, firestore.indexes.json, storage.rules
├── docs/requisiti.md, docs/piano.md
└── CLAUDE.md, .mcp.json, .claude/, stacks/   # kit: solo locale, esclusi con .gitignore
```

## Perimetri

| Competenza | Può modificare |
|---|---|
| backend | `app/backend/**`, `firestore.rules`, `firestore.indexes.json`, `storage.rules` |
| frontend | `app/frontend/**` |
| mobile | `app/mobile/**` |
| agente | `app/backend/src/agent/**` e i suoi test; schema dati dell'agente (regole e indici Firestore) |

## Skill da leggere per prime

Tutte le skill in `.claude/skills/` restano disponibili; queste sono il punto di partenza.

| Competenza | Skill |
|---|---|
| backend | firebase-functions-backend, security-firebase-deploy, firebase-storage, typescript-patterns, api-design, error-handling |
| frontend | reactjs-web, security-reactjs-web, firebase-web, react-patterns, react-testing, frontend-a11y, e2e-testing |
| mobile | expo-mobile, security-expo-mobile, mobile-store-compliance, firebase-mobile, react-native-patterns |
| agente | app-agent, agent-security-hardening, ocr-document-intake (se ci sono documenti), più le skill del backend |
| tutti | git-workflow, local-preview; di dominio quando servono: custom-app, saas-gestionale, data-charts, maps-geolocation, marketplace-escrow, ocr-document-intake, svg-assets… |

## Story di fondazione (prime del piano)

**Backend (Cloud Functions)** — file scritti a mano secondo `firebase-functions-backend` (niente `firebase init` interattivo):
- `firebase.json` con `functions.source = "app/backend"`, runtime Node.js 22, regole Firestore e Storage, sezione `emulators` (UI 4000, functions 5001, firestore 8080, auth 9099, storage 9199), hosting con `public = "app/frontend/dist"` e rewrite `/api/**` verso la function `api`;
- `.firebaserc` con `{"projects": {"default": "demo-<nome>"}}` finché l'utente non indica un progetto reale;
- `app/backend`: `package.json` (script `lint`, `test`, `build`, `serve`), `tsconfig.json`, `src/index.ts` con una function HTTP `api` e `GET /api/health`;
- `firestore.rules` e `storage.rules` che negano tutto, con test delle regole sull'emulatore.

**Frontend web**:
- `npm create vite@latest app/frontend -- --template react-ts --no-interactive`
- poi Vitest + Testing Library, script `lint`, `test`, `build`; client Firebase (`firebase-web`, emulatori con `VITE_USE_EMULATOR=true`); pagina "Configurazione mancante"; `window.__APP_READY__ = true`.

**App mobile**:
- `npx create-expo-app@latest app/mobile --template default --yes --no-agents-md`
- poi `app.config.ts`, jest-expo + Testing Library, script `lint`, `test`, `typecheck`; SDK `firebase` modulare (`firebase-mobile`).

**Agente**:
- `app/backend/src/agent/` secondo `app-agent`: `npm --prefix app/backend i @anthropic-ai/sdk zod`, modello finto per i test, script `agent:once`;
- registro delle esecuzioni (collezione `agentRuns`) già nella Story di fondazione dell'agente.

## Variabili d'ambiente (solo nomi; i valori stanno nei `.env` locali esclusi da git)

| File | Variabili |
|---|---|
| `app/backend/.env.example` | eventuali parametri non segreti; i segreti con `firebase functions:secrets:set` (`ANTHROPIC_API_KEY`) |
| `app/frontend/.env.example` | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_APP_ID`, `VITE_USE_EMULATOR` |
| `app/mobile/.env.example` | `EXPO_PUBLIC_FIREBASE_*` (stessi valori pubblici del web), `EXPO_PUBLIC_USE_EMULATOR`, `EXPO_PUBLIC_EMULATOR_HOST` (IP del PC) |

## Anteprima in locale (skill `local-preview`)

| Cosa | Comando | Dove si apre |
|---|---|---|
| Emulatori (dati, utenti, file) | `firebase emulators:start --project demo-<nome>` | http://localhost:4000 |
| API (Functions) | con gli emulatori | http://localhost:5001/demo-<nome>/<regione>/api/api/health |
| App web | `npm --prefix app/frontend run dev` | http://localhost:5173 |
| App mobile | `cd app/mobile && npx expo start` | codice QR con Expo Go (stessa Wi-Fi) |
| Agente | `npm --prefix app/backend run agent:once` | esito nel registro delle esecuzioni e nell'interfaccia |

## Controlli del revisore

- Backend: `npm ci`, `lint`, `test`, `build` in `app/backend`; regole Firestore e Storage testate con l'emulatore (`firebase emulators:exec --only firestore,storage,auth --project demo-<nome> "npm --prefix app/backend test"`)
- Frontend: `npm ci`, `lint`, `test`, `build` in `app/frontend`; la build si apre senza errori nella console
- Mobile: `npm ci`, `lint`, `test`, `typecheck`, `npx expo export --platform ios --platform android` in `app/mobile`; checklist di `mobile-store-compliance`
- Agente: test con modello finto e pagine di esempio; limiti di passi e costo testati; chiave solo nel backend
- Percorsi critici dell'app web: test end-to-end con Playwright (`app/frontend/e2e`, subagente `e2e-runner`) contro l'anteprima locale
- Revisori specializzati in parallelo secondo i file cambiati (skill `pr-review`, §5): `typescript-reviewer`, `react-reviewer`, `security-reviewer`, `silent-failure-hunter`, `pr-test-analyzer`
- Sempre: nessun segreto nel diff, perimetro rispettato, criteri di accettazione coperti; gli hook del kit bloccano commit su main e segreti e controllano i tipi a fine turno

## Agente nell'applicazione

- Vive in `app/backend/src/agent/` (skill `app-agent`).
- Avvio pianificato: Cloud Function `onSchedule` (online richiede il piano Blaze); avvio su richiesta: function `onCall` riservata al ruolo previsto dai requisiti.
- Chiave: `defineSecret("ANTHROPIC_API_KEY")`; in locale, solo se l'utente la mette in `app/backend/.secret.local`, altrimenti modello finto.
- Registro: collezione `agentRuns` (lettura per ruolo, scrittura solo dal server); risultati in `agentResults` come proposte da confermare.

## Rilascio

- Configurazione una tantum: `/configura-deploy` (modo "unione + approvazione"). A ogni unione su `main` solo verifica automatica; online quando l'utente scrive "pubblica" (`/rilascia`) o approva su expo.dev.
- Web: flusso GitHub Actions `pubblica-web.yml` (Hosting, Functions, regole) con un account di servizio salvato dall'utente nei segreti; serve un progetto Firebase reale con piano Blaze (le funzioni pianificate dell'agente lo richiedono comunque). Alternativa manuale: skill `firebase-release`.
- App mobile: Expo Workflows `app/mobile/.eas/workflows/pubblica.yml` con approvazione su expo.dev (build e invio a TestFlight e al test interno di Play, oppure aggiornamento immediato). Alternativa manuale: skill `eas-release`; regole in `mobile-store-compliance`; pubblicazione al pubblico dall'utente.
- Agente: chiave di Claude impostata dall'utente nell'ambiente di produzione; limiti di costo giornalieri attivi prima del primo avvio pianificato.
