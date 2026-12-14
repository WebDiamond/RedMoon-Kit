---
name: pr-review
description: Controlli del revisore prima di ogni pull request - perimetro, installazione, lint, test, build, segreti, sicurezza per stack (regole Firestore e Storage, RLS e token Supabase, chiavi dell'agente AI), criteri di accettazione, qualità - con esito APPROVATA o DA CORREGGERE. Usala per ogni revisione.
---

# Revisione

## 1. Controlli automatici (bloccanti)

Sul ramo della Story, per ogni cartella toccata (`app/backend`,
`app/frontend`, `app/mobile`):

```bash
git diff --name-only main...HEAD
npm ci
npm run lint
npm test
npm run build            # mobile: npx expo export --platform ios --platform android
npm audit --audit-level=high
```

| Controllo | Come | Bloccante se |
|---|---|---|
| Perimetro | elenco dei file cambiati | file fuori dalla competenza della Story (skill `git-workflow`) |
| Segreti | cerca nel diff: `sk-ant-`, `AIza`, `service_role`, `-----BEGIN`, `private_key`, file `.env` | qualunque chiave o file di segreti |
| Test | esito reale | un test fallisce o i criteri non hanno test |
| Dipendenze | `npm audit` | vulnerabilità alte o critiche senza motivazione |

## 2. Sicurezza per stack

**Firebase** (`security-firebase-deploy`, `firebase-storage`):
- nessun `allow read, write: if true`; letture pubbliche solo con commento `// pubblico: <motivo>`;
- regole cambiate → test delle regole con l'emulatore presenti e verdi;
- Functions: autenticazione e ruolo controllati nel server, input validato.

**Express + Supabase** (`security-express-supabase`):
- RLS attiva su ogni tabella nuova, policy strette, `with check` sugli update;
- `service_role` solo nel backend; nessuna migrazione già su `main` modificata;
- ogni rotta dei dati dietro verifica del token; query parametrizzate.

**Frontend e mobile** (`security-reactjs-web`, `security-expo-mobile`):
- niente `dangerouslySetInnerHTML`, `eval`, URL non validati;
- solo valori pubblici in `VITE_*` / `EXPO_PUBLIC_*`; token in archiviazione sicura (mobile).

**Agente nell'applicazione** (`app-agent`):
- chiave dell'API di Claude solo nel backend; limiti di passi, token e costo;
- contenuti presi dal web trattati come dati, mai come istruzioni;
- azioni con conseguenze solo come proposte da confermare;
- test con modello finto e pagine di esempio, senza rete.

## 3. Revisione del contenuto

- Ogni criterio di accettazione: soddisfatto? da quale test o file?
- Testi per l'utente in italiano, chiari; errori che dicono cosa fare.
- Niente codice morto, duplicazioni evidenti, `console.log` dimenticati,
  `TODO` senza Story.
- Frontend: se possibile avvia la build e controlla che la pagina si carichi
  senza errori nella console.

## 4. Esito

`APPROVATA` solo se nessun bloccante. Altrimenti `DA CORREGGERE` con elenco
preciso (file, riga, cosa cambiare). Dopo due giri DA CORREGGERE sulla stessa
Story, la sessione principale si ferma e chiede all'utente.

## 5. Revisori specializzati (in parallelo al revisore)

La sessione principale li lancia insieme al `revisore`, solo quando servono.
Sono di sola lettura e rispondono `NESSUN PROBLEMA` o `PROBLEMI` con
bloccanti e non bloccanti.

| Se il ramo cambia… | Lancia |
|---|---|
| file `.ts`, `.tsx`, `.js`, `.mjs` | `typescript-reviewer` |
| file `.tsx` / `.jsx` (componenti React o React Native) | `react-reviewer` |
| `supabase/migrations/**`, file `.sql`, query al database | `database-reviewer` |
| accesso e ruoli, regole Firestore/Storage, policy RLS, upload, rotte nuove, gestione di segreti, agente nell'applicazione | `security-reviewer` |
| codice del backend o dell'agente (rete, file, database, lavori pianificati) | `silent-failure-hunter` |
| Story di peso 3 o più, oppure Story che correggono un bug | `pr-test-analyzer` |
| `assets-src/**`, `app/frontend/public/assets/blender/**` (profilo gioco) | nessun revisore in più: il `revisore` esegue `node scripts/asset/controlla.mjs`, apre ogni `anteprima.png` cambiata e la confronta con la Story e `assets-src/STILE.md` (skill `blender-assets-2d`, §7) |
| `app/desktop/**` (involucro Steam) | `security-reviewer`, con la checklist della skill `steam-release` (§8) |

Un bloccante di qualunque revisore vale come bloccante della Story. I non
bloccanti vanno nel corpo della pull request, in una sezione "Da valutare".

## 6. Controlli automatici del kit (hook)

Alcuni controlli girano da soli, senza che nessuno li chieda
(`.claude/hooks/`, registrati in `.claude/settings.json`):

- prima di ogni comando `git`: blocco dei commit su `main`, dei push forzati
  e dei commit che contengono file `.env`, chiavi o token riconoscibili;
- a fine turno: controllo dei tipi TypeScript nelle app modificate; se ci
  sono errori, Claude li deve correggere prima di chiudere.

Gli hook non sostituiscono la revisione: sono una rete di sicurezza.

