# Profilo `gioco-firebase-steam`

**Gioco 2D — Phaser 4 + Vite, asset da Blender, backend Firebase, versione Steam (Windows)**

Cosa si costruisce: un gioco 2D che si gioca nel browser (Firebase Hosting) e
come applicazione per Windows su Steam (involucro Electron). Gli asset
grafici si creano in Blender, comandato da Claude via MCP.
Competenze (le uniche che il pianificatore può usare): `backend`, `gioco`, `asset`.

## Struttura

```
/
├── app/
│   ├── frontend/        # il gioco: Phaser 4 + Vite + TypeScript (web e contenuto del pacchetto Steam)
│   │   └── public/assets/blender/   # asset prodotti da Blender + assets.json
│   ├── desktop/         # involucro Electron per Steam (dall'esempio di steam-release)
│   └── backend/         # Cloud Functions v2: accesso Steam, classifiche, salvataggi
├── assets-src/          # sorgenti Blender: STILE.md e <categoria>/<nome>/ (asset.json, genera.py, .blend, anteprima)
├── scripts/asset/       # impacchetta.mjs, controlla.mjs
├── firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
├── .gitattributes       # Git LFS per .blend, .png e audio
├── docs/requisiti.md, docs/piano.md
└── CLAUDE.md, .mcp.json, .claude/, stacks/   # kit: solo locale, esclusi con .gitignore
```

## Perimetri

| Competenza | Subagente | Può modificare |
|---|---|---|
| backend | `backend` | `app/backend/**`, `firestore.rules`, `firestore.indexes.json` |
| gioco | `gioco` | `app/frontend/**` tranne `public/assets/**` (solo `public/assets/placeholders/`), `app/desktop/**` |
| asset | `artista-2d` | `assets-src/**`, `app/frontend/public/assets/blender/**` |

## Skill da leggere per prime

Tutte le skill in `.claude/skills/` restano disponibili; queste sono il punto di partenza.

| Competenza | Skill |
|---|---|
| backend | firebase-functions-backend, security-firebase-deploy, typescript-patterns, api-design, error-handling, steam-release (§3.1 accesso Steam) |
| gioco | phaser-game (e le skill ufficiali in `app/frontend/node_modules/phaser/skills/`), firebase-web, security-reactjs-web (parti non React: CSP, segreti, archiviazione dei token), steam-release, typescript-patterns, e2e-testing |
| asset | blender-assets-2d |
| tutti | git-workflow, local-preview |

## Story di fondazione (prime del piano)

**Repository**:
- Git LFS: `git lfs install`, `git lfs track "*.blend" "*.png" "*.wav" "*.ogg" "*.mp3"`; `.gitignore` con `assets-src/**/render/`, `*.blend1`, `app/desktop/release/`, `app/desktop/out/`, `steam_appid.txt`.

**Backend (Cloud Functions)** — come `firebase-functions-backend` (niente `firebase init` interattivo):
- `firebase.json` con `functions.source = "app/backend"`, runtime Node.js 22, regole Firestore, `emulators` (UI 4000, functions 5001, firestore 8080, auth 9099), hosting con `public = "app/frontend/dist"`;
- `.firebaserc` con `demo-<nome>` finché l'utente non indica un progetto reale;
- `app/backend`: `package.json` (script `lint`, `test`, `build`, `serve`), `src/index.ts` con `GET /api/health`;
- `firestore.rules` che negano tutto, con test sull'emulatore.

**Asset — guida di stile** (subagente `artista-2d`):
- `assets-src/STILE.md`: palette (5–8 colori esadecimali), vista, scala ortogonale, dimensione dei fotogrammi, pixel art sì/no, contorni, direzione della luce;
- un asset campione (es. il personaggio principale fermo) da far approvare all'utente guardando `anteprima.png`.

**Gioco** (subagente `gioco`):
- `npm create vite@latest app/frontend -- --template vanilla-ts --no-interactive`, poi `phaser`, `firebase`, devDependencies `vitest`, `sharp`, `@playwright/test`, eslint; `base: './'` in `vite.config.ts`;
- scene Boot, Preload (manifesto `assets/blender/assets.json`), Menu, Game, UI; segnaposto finché mancano gli asset; tastiera e controller; `window.__GAME_READY__ = true`;
- client Firebase con emulatori (`VITE_USE_EMULATOR=true`) e funzionamento senza configurazione.

**Dopo il primo ciclo di gioco completo**:
- `gioco`: `app/desktop` copiando `.claude/skills/steam-release/examples/desktop/` (pacchetto Windows con `npm run package`);
- `backend`: funzione `accessoSteam` e classifiche validate dal server;
- `gioco`: accesso con l'identità Steam e obiettivi.

## Variabili d'ambiente (solo nomi; i valori stanno nei `.env` locali esclusi da git)

| File | Variabili |
|---|---|
| `app/backend/.env.example` | `STEAM_APP_ID` (non segreto); il segreto `STEAM_WEB_API_KEY` con `firebase functions:secrets:set` |
| `app/frontend/.env.example` | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_USE_EMULATOR` |
| `app/desktop/.env.example` | `STEAM_DEV_APP_ID=480` (solo sviluppo, app di prova di Valve) |

## Server MCP di Blender

`/nuovo-progetto` aggiunge a `.mcp.json`:

```json
"blender": {
  "command": "cmd",
  "args": ["/c", "uvx", "mcp-for-blender"],
  "env": { "DISABLE_TELEMETRY": "true" }
}
```

Servono `uv` e Blender sul PC, con l'addon *MCP for Blender* attivo e il
server avviato (guida, sezione 2). Gli strumenti che scaricano o generano
asset esterni sono bloccati in `.claude/settings.json`.

## Anteprima in locale (skill `local-preview`)

| Cosa | Comando | Dove si apre |
|---|---|---|
| Emulatori (dati, utenti) | `firebase emulators:start --project demo-<nome>` | http://localhost:4000 |
| Gioco nel browser | `npm --prefix app/frontend run dev` | http://localhost:5173 |
| Versione per PC | `npm --prefix app/frontend run build` poi `npm --prefix app/desktop start` (Steam aperto per obiettivi e accesso; senza Steam il gioco parte lo stesso) | finestra del gioco |
| Blender | aperto dall'utente, server MCP avviato | — |

## Controlli del revisore

- Backend: `npm ci`, `lint`, `test`, `build` in `app/backend`; regole testate con l'emulatore
- Gioco: `npm ci`, `lint`, `typecheck`, `test`, `build` in `app/frontend`; la build si apre senza errori in console e arriva a `__GAME_READY__`; screenshot del menu e di una partita
- Involucro: `npm ci` (con `ELECTRON_SKIP_BINARY_DOWNLOAD=1`), `lint`, `test` in `app/desktop`; checklist sicurezza di `steam-release` (§2, §8)
- Asset: `node scripts/asset/controlla.mjs` senza errori; ogni `anteprima.png` cambiata aperta e confrontata con la Story e `STILE.md`
- Percorsi critici: test Playwright in `app/frontend/e2e` (subagente `e2e-runner`)
- Revisori specializzati in parallelo secondo i file cambiati (skill `pr-review`, §5)
- Sempre: nessun segreto nel diff, perimetro rispettato, criteri di accettazione coperti

## Rilascio

- Configurazione una tantum: `/configura-deploy` (modo "unione + approvazione"). A ogni unione su `main` solo verifica automatica; online quando l'utente lo chiede.
- Web: flusso GitHub Actions `pubblica-gioco.yml`, destinazione `web` (Firebase Hosting, Functions, regole); serve un progetto Firebase reale con piano Blaze. Alternativa manuale: skill `firebase-release`.
- Steam: stesso flusso, destinazione `steam`: pacchetto Windows costruito su GitHub e caricato sul ramo beta di Steam (`game-ci/steam-deploy`). L'utente prova dal client Steam e porta la build sul ramo `default` da Steamworks. Alternativa manuale: `steamcmd` dal PC (skill `steam-release`, §6.B).
- Pagina dello store, Steam Direct, revisione Valve e uscita: dall'utente (skill `steam-release`, §7).
