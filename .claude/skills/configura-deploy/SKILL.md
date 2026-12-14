---
name: configura-deploy
description: Configura una volta per progetto la pubblicazione "unione + approvazione" - a ogni unione su main il web viene verificato e va online solo su approvazione (pulsante su GitHub o "pubblica" in chat), l'app mobile attende un'approvazione su expo.dev prima di compilare e inviare agli store o pubblicare un aggiornamento immediato, il gioco va sul web o sul ramo beta di Steam solo su richiesta. Usala quando l'utente vuole preparare il deploy di un progetto o cambiarne la configurazione.
disable-model-invocation: true
argument-hint: "[web | mobile | steam | tutto]"
---

# Configura il deploy (unione + approvazione)

Cosa configurare: $ARGUMENTS (se vuoto: tutto ciò che il profilo prevede).

## 0. Come funzionerà

| Parte | A ogni unione su `main` | Va online quando |
|---|---|---|
| Web (sito, backend, database) | GitHub Actions verifica solo le app cambiate: installazione, lint, test, build (dipendenze in cache). Niente va online; se cambiano solo documenti o solo l'app mobile, nessuna verifica | l'utente preme **Run workflow** su GitHub (Actions → Pubblica web) oppure scrive "pubblica" e Claude lancia `gh workflow run pubblica-web.yml --ref main` |
| App mobile | se l'unione tocca `app/mobile`, Expo Workflows si ferma su **Approvazione** | l'utente approva su expo.dev; poi Expo compila e invia a TestFlight e al test interno di Play, oppure pubblica un aggiornamento immediato se non è cambiato codice nativo |

Perché non le approvazioni di GitHub: nei repository privati con piano Free,
Pro o Team gli ambienti con revisori obbligatori non sono disponibili; il
pulsante "Run workflow" e il comando `gh workflow run` funzionano invece con
ogni piano.

Spiega questa tabella all'utente in poche righe prima di iniziare.

## 1. Regole

- Prima di attivare i flussi, ogni app (`app/*`) deve avere il suo
  `package-lock.json` nel repository: serve a `npm ci` e alla cache delle
  dipendenze (senza, il flusso si ferma con "Some specified paths were not
  resolved").

- **Le chiavi le inserisce l'utente**, nel suo terminale o nei pannelli web
  (GitHub, Render, Expo, Firebase, Supabase). Tu non chiedi, non leggi e non
  stampi mai valori di chiavi. Per i segreti di GitHub dai all'utente il
  comando da lanciare lui:
  `Get-Content <percorso-del-file> -Raw | gh secret set NOME` (da file) oppure
  `gh secret set NOME` (chiede il valore senza mostrarlo).
- I valori **non segreti** (id dei progetti) li imposti tu con
  `gh variable set NOME --body <valore>`.
- I file di flusso li scrivi su un ramo `configura-deploy`, con pull request,
  come ogni altra modifica.
- Alla fine scrivi la configurazione nelle "Decisioni" di `CLAUDE.md`.

## 2. Web — stack Firebase

**L'utente, una volta:**
1. Progetto Firebase reale con piano **Blaze**.
2. Google Cloud → IAM → **Account di servizio** → crea `github-deploy` con
   questi ruoli (punto di partenza; se il primo deploy fallisce per un
   permesso, l'errore nomina il ruolo mancante: lo aggiunge e si riprova):
   *Firebase Hosting Admin*, *Cloud Functions Admin*, *Service Account User*,
   *Firebase Rules Admin*, *API Keys Viewer*; nei profili "+ agente" anche
   *Cloud Scheduler Admin* e *Secret Manager Viewer*.
3. Chiavi → Aggiungi chiave → JSON; poi, dalla cartella del progetto:
   `Get-Content <percorso>\chiave.json -Raw | gh secret set FIREBASE_SERVICE_ACCOUNT`
   e cancella il file JSON.
4. Profili "+ agente": `firebase functions:secrets:set ANTHROPIC_API_KEY`.

**Tu:**
1. `.firebaserc` con l'id reale come `default`;
   `gh variable set FIREBASE_PROJECT_ID --body <id>`.
2. Configurazione pubblica dell'app web (Firebase → Impostazioni progetto →
   Le tue app → app web): l'utente ti dà i valori, che non sono segreti, e tu
   li imposti con `gh variable set` come `VITE_FIREBASE_API_KEY`,
   `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
   `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_APP_ID` (servono alla build
   del sito). Limita la chiave API ai domini del sito nella console di Google
   Cloud (skill `security-firebase-deploy`).
3. Copia `templates/pubblica-web-firebase.yml` in
   `.github/workflows/pubblica-web.yml`.

## 3. Web — stack Express + Supabase (database Supabase, server e sito su Render)

**L'utente, una volta:**
1. **Supabase**: crea il progetto online; annota il *Project ref* (lo dà a
   te, non è segreto) e la password del database. Account → *Access Tokens*
   → nuovo token. Poi:
   `gh secret set SUPABASE_ACCESS_TOKEN` e `gh secret set SUPABASE_DB_PASSWORD`.
2. **Render** (render.com), collegando il repository GitHub:
   - **Web Service** per il backend: Root Directory `app/backend`, Build
     `npm ci && npm run build`, Start `npm start`; variabili d'ambiente
     `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
     `CORS_ORIGINS` (indirizzo del sito) e, nei profili "+ agente",
     `ANTHROPIC_API_KEY`.
   - **Static Site** per il sito (se c'è il frontend): Root Directory
     `app/frontend`, Build `npm ci && npm run build`, Publish `dist`;
     variabili `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`
     (indirizzo del backend); regola di riscrittura `/*` → `/index.html`.
   - Su entrambi: **Auto-Deploy: Off**; poi Settings → **Deploy Hook** →
     copia l'indirizzo e salvalo con `gh secret set RENDER_DEPLOY_HOOK_BACKEND`
     e `gh secret set RENDER_DEPLOY_HOOK_WEB`.
   - Il piano gratuito di Render mette in pausa i servizi inattivi: per un
     cliente valuta un piano a pagamento.

**Tu:**
1. `gh variable set SUPABASE_PROJECT_ID --body <ref>`.
2. Copia `templates/pubblica-web-supabase.yml` in
   `.github/workflows/pubblica-web.yml`.
3. Ricorda all'utente: le migrazioni vanno online prima del server, quindi
   devono restare compatibili con la versione precedente (skill
   `database-migrations`).

Se l'utente preferisce un altro hosting per il server o il sito, adatta i
passi "Server Express" e "Sito" del flusso a quel servizio (deploy hook o CLI)
e scrivi la scelta nelle Decisioni.

## 4. App mobile (entrambi gli stack)

**Prima:** le chiavi degli store devono essere già su Expo (guida, sezione
8.3: `eas credentials`, primo pacchetto Android caricato a mano).

**L'utente, una volta:**
1. Su expo.dev → progetto → impostazioni **GitHub**: installa l'app di Expo
   e collega il repository; se viene chiesta una cartella di base, indica
   `app/mobile`.
2. Una prima build di produzione da terminale, se non è mai stata fatta
   (le credenziali devono esistere prima che il flusso parta):
   `cd app/mobile` poi `npx eas-cli build --profile production --platform all`.

**Tu:**
1. `app/mobile/eas.json`: profilo `build.production`; `submit.production`
   con `android.track: "internal"` e `ios.ascAppId` (l'Apple ID numerico
   dell'app, non segreto).
2. Aggiornamenti immediati: `npx eas-cli update:configure` in `app/mobile`
   (se fa domande, le completa l'utente); in `app.config.ts`
   `runtimeVersion: { policy: "fingerprint" }`.
3. Copia `templates/eas-pubblica.yml` in `app/mobile/.eas/workflows/pubblica.yml`.

Spiega all'utente: a ogni unione su `main` che tocca `app/mobile`, su
expo.dev comparirà un flusso "Pubblica app" in attesa di approvazione; se
non vuole pubblicare, lo rifiuta (o lo lascia scadere dopo 30 giorni) e non
succede nulla. Alla prima unione che tocca l'app controlla con lui che il
flusso sia partito: se non parte, il filtro `paths` va tolto (commento nel file).

## 5. Gioco (profilo `gioco-firebase-steam`)

Un solo flusso, `templates/pubblica-gioco.yml` → `.github/workflows/pubblica-gioco.yml`,
con la destinazione scelta all'avvio: `web`, `steam` o `tutto`.

**Web**: come §2 (Firebase con Blaze, account di servizio nel segreto
`FIREBASE_SERVICE_ACCOUNT`, variabili `FIREBASE_PROJECT_ID` e `VITE_FIREBASE_*`).
In più l'utente dà all'account di servizio delle funzioni il ruolo *Service
Account Token Creator* (serve a `accessoSteam` per creare l'accesso) e
imposta `firebase functions:secrets:set STEAM_WEB_API_KEY`.

**Steam — l'utente, una volta** (guida, sezione 8.4):
1. Steamworks: app creata (Steam Direct pagato), depot Windows, ramo beta
   (es. `beta`) in *SteamPipe → Builds*.
2. Un **account Steam dedicato al caricamento** (non il suo principale),
   aggiunto in Steamworks con i soli permessi *Modifica metadati dell'app* e
   *Pubblica modifiche su Steam*, con Steam Guard via email.
3. Sul suo PC installa steamcmd, accede una volta con quell'account e il
   codice di Steam Guard, poi salva il file di accesso nei segreti:

   ```powershell
   cd C:\steamcmd
   .\steamcmd.exe +login <account-di-caricamento> +quit
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\steamcmd\config\config.vdf")) | gh secret set STEAM_CONFIG_VDF
   gh secret set STEAM_USERNAME
   ```

**Tu:**
1. `gh variable set STEAM_APP_ID`, `STEAM_DEPOT_WINDOWS`, `STEAM_BETA_BRANCH`
   con i valori che ti dà l'utente (non segreti). Mai `default` come ramo.
2. Copia il modello del flusso.
3. Spiega: il `config.vdf` scade; quando il caricamento fallisce per
   l'accesso o "License expired", l'utente ripete il passo 3.

La build arriva sul ramo beta: l'utente la prova dal client Steam (Proprietà →
Beta) e la porta su `default` da Steamworks quando vuole che la vedano i
giocatori.

## 6. Prova e chiusura

1. Pull request `configura-deploy` → revisione → unione (su richiesta dell'utente).
2. Controlla su GitHub (`gh run list --workflow pubblica-web.yml`) che la
   verifica dell'unione sia passata.
3. Prima pubblicazione web insieme all'utente: `gh workflow run
   pubblica-web.yml --ref main` (gioco: `gh workflow run pubblica-gioco.yml
   --ref main -f destinazione=web`), poi `gh run watch`; apri l'indirizzo del
   sito e `/api/health` e verifica che rispondano. Per Steam, primo caricamento
   con `-f destinazione=steam` e prova dell'utente dal ramo beta.
4. Mobile: l'utente approva il flusso su expo.dev; segui con lui l'arrivo
   in TestFlight e nel test interno.
5. "Decisioni" di `CLAUDE.md`: modo "unione + approvazione", servizi usati,
   indirizzi pubblici, nomi di segreti e variabili (mai i valori).
