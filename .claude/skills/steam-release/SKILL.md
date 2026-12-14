---
name: steam-release
description: >
  Pubblicazione su Steam dei giochi web del progetto: involucro desktop
  Electron in app/desktop (sicurezza della finestra, Steamworks nel processo
  principale via IPC, obiettivi, accesso Firebase con l'identità Steam,
  salvataggi, Steam Deck), pacchetto Windows (Linux facoltativo), caricamento
  con SteamPipe sul ramo beta dal flusso approvato di GitHub Actions o con
  steamcmd dal PC dell'utente, passi che restano all'umano (Steam Direct,
  pagina Coming Soon, revisione, ramo default). Usala per ogni Story sulla
  versione Steam di un gioco e per revisionarne le pull request.
---

# Giochi su Steam

## 0. Chi fa cosa

| Parte | Chi |
|---|---|
| Gioco (Phaser) in `app/frontend` e involucro in `app/desktop` | subagente `gioco` (competenza `gioco`) |
| Asset grafici da Blender | subagente `artista-2d` (competenza `asset`, skill `blender-assets-2d`) |
| Funzione `accessoSteam` e classifiche in `app/backend` | subagente `backend` |
| Pacchetto Windows e caricamento sul ramo beta | flusso GitHub Actions approvato dall'utente (`/configura-deploy`, §6.A) oppure `steamcmd` dal PC dell'utente (§6.B) |
| Account Steamworks, Steam Direct, pagina dello store, revisione, prezzo, **ramo default** (pubblico) | **umano** |

Valve **non permette** di pubblicare sul ramo `default` da riga di comando:
il passaggio ai giocatori è sempre un'azione umana nel sito partner.

## 1. Struttura di `app/desktop/`

Esempio completo e testato in `examples/desktop/` (TypeScript, test con
`node --test`): copialo se la cartella non esiste.

```
app/desktop/
├── package.json            # script build, lint, test, package (obbligatori)
├── electron-builder.json   # pacchetti "dir" per Windows e Linux x64
├── achievements.json       # elenco degli obiettivi ammessi (uguale a Steamworks)
├── src/main.ts             # finestra, protocollo app://, IPC, Steam
├── src/preload.ts          # unica API esposta al gioco: window.desktop
├── src/paths.ts            # app://game/... → file del gioco, senza uscire dalla cartella
├── src/steam.ts            # adattatore Steamworks + versione senza Steam
├── scripts/collect.mjs     # copia i pacchetti in out/windows e out/linux + librerie Steam
└── test/
```

`npm run package` produce **`out/windows/`**, la cartella caricata nel depot
Windows. Se le Decisioni di `CLAUDE.md` prevedono anche Linux (Steam Deck
nativo), `npm run package:linux` produce anche `out/linux/`. Lo Steam Deck
esegue comunque la versione Windows tramite Proton.

## 2. Sicurezza della finestra (bloccante nel revisore)

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; mai
  `webSecurity: false`, `allowRunningInsecureContent`, modulo `remote`.
- Il gioco si serve da **`app://game/`** con `protocol.handle` (non `file://`):
  stessa origine per i caricamenti di Phaser e nessun accesso al resto del disco.
- `setWindowOpenHandler` → link `https` nel browser di sistema, nient'altro;
  `will-navigate` bloccato fuori da `app://game/`.
- **Steamworks solo nel processo principale.** La finestra chiama
  `window.desktop.unlockAchievement(id)` (preload + `contextBridge`); il main
  accetta solo id presenti in `achievements.json`. API esposte al gioco:
  `steamStatus()`, `unlockAchievement(id)`, `authTicket()`, `quit()`.
- La documentazione di alcune librerie Steam suggerisce
  `nodeIntegration: true` / `contextIsolation: false` per usarle nella pagina:
  **vietato** nel kit. Si usano dal main.

## 3. Steamworks

- Libreria: `@pipelab/steamworks.js` (fork mantenuto di steamworks.js, binari
  già compilati per Windows e Linux). Versione fissa in `package.json`.
- `steamworks.init()` senza argomenti quando il gioco parte da Steam; in
  sviluppo `STEAM_DEV_APP_ID=480` (app di prova di Valve). Se Steam non
  c'è, l'adattatore restituisce la versione offline: **il gioco deve partire
  comunque** (test, sviluppo, revisione).
- **`steam_appid.txt` non si distribuisce mai** né si committa (bloccato dal
  perimetro e dal caricatore).
- Le librerie `steam_api64.dll` / `libsteam_api.so` vanno accanto
  all'eseguibile: le copia `scripts/collect.mjs`. I moduli nativi restano fuori
  dall'archivio asar (`asarUnpack`).
- Overlay di Steam: `electronEnableSteamOverlay()` funziona in modo affidabile
  solo su Windows; il gioco non deve dipenderne.
- **Obiettivi**: gli stessi nomi in Steamworks (Stats & Achievements) e in
  `achievements.json`; li definisce l'umano nel sito partner.
- **Accesso al backend con l'identità Steam** (§3.1).
- **Salvataggi**: file in `app.getPath("userData")`; per sincronizzarli
  l'umano attiva **Steam Auto-Cloud** su quel percorso nel sito partner.
  Niente API cloud nel codice se non richieste dal ticket.

### 3.1 Accesso Firebase con l'identità Steam

1. Il gioco chiama `window.desktop.authTicket()`; il main usa
   `auth.getAuthTicketForWebApi("firebase-accesso")` e restituisce il
   biglietto in esadecimale (già nell'esempio, `TICKET_IDENTITY`).
2. Il gioco lo manda alla funzione callable `accessoSteam` (`app/backend`).
3. La funzione chiama
   `GET https://partner.steam-api.com/ISteamUserAuth/AuthenticateUserTicket/v1/`
   con `key` (chiave **Publisher Web API**, segreto `STEAM_WEB_API_KEY` con
   `firebase functions:secrets:set`), `appid` (`STEAM_APP_ID`, parametro non
   segreto), `ticket` e `identity=firebase-accesso`. Accetta solo se
   `response.params.result === "OK"` e `publisherbanned` è falso; usa
   `response.params.steamid` (il giocatore reale; `ownersteamid` può
   differire con la Condivisione familiare).
4. Restituisce `admin.auth().createCustomToken("steam:" + steamid)`; il gioco
   entra con `signInWithCustomToken`.

- Il biglietto vale una volta: niente cache lato client.
- `createCustomToken` dentro Cloud Functions richiede che l'account di
  servizio delle funzioni abbia il ruolo *Service Account Token Creator* su
  se stesso (passo dell'utente in Google Cloud → IAM, una volta).
- Test della funzione con `fetch` simulato: biglietto valido, non valido,
  giocatore bannato, Steam non raggiungibile (errore chiaro, nessun token).
- La chiave Publisher si crea in Steamworks → Utenti e permessi → Gestisci
  gruppi → gruppo con permesso Web API → Crea chiave Web API. La crea e la
  imposta l'utente; non passa mai dalla chat.

## 4. Il gioco dentro l'involucro (subagente gioco)

- Il gioco resta un sito: funziona nel browser **e** in `app://game/`. Le
  funzioni desktop si usano solo se `window.desktop` esiste.
- **Steam Deck**: risoluzione 1280×800 senza tagli, testi leggibili (≥ 12 px
  reali), **controller** con la Gamepad API del browser, nessuna funzione che
  richieda tastiera fisica o mouse per proseguire.
- Schermo intero (F11 / opzione nel menu), pausa quando la finestra perde il
  fuoco, uscita dal menu (`window.desktop.quit()`).
- Nessuna dipendenza da servizi web per giocare in single player (offline).

## 5. Pacchetti

```bash
npm run package         # build TypeScript → electron-builder --dir --win --x64 → out/windows
npm run package:linux   # in più anche out/linux, solo se deciso
```

- Da Linux: `win.signAndEditExecutable: false` evita Wine (l'eseguibile
  Windows non avrà icona e dati di versione incorporati; Steam usa le sue icone).
- Firma del codice: non necessaria per Steam su Windows; macOS non è coperto
  (serve un Mac con notarizzazione).
- Il revisore in revisione **non** scarica Electron
  (`ELECTRON_SKIP_BINARY_DOWNLOAD=1`): i test non devono avviare Electron.

## 6. Caricamento sul ramo beta (solo su richiesta o approvazione dell'utente)

Il ramo è sempre un ramo beta (es. `beta`), **mai `default`**: Valve non lo
consente da riga di comando e il passaggio ai giocatori resta all'umano (§7).

### 6.A Flusso approvato (consigliato, configurato con `/configura-deploy`)

`.github/workflows/pubblica-gioco.yml`: a ogni unione su `main` solo la
verifica; quando l'utente scrive "pubblica steam" (o preme *Run workflow*
scegliendo `steam`):

1. su `windows-latest`: build di `app/frontend`, `npm ci` e `npm run package`
   in `app/desktop`, controllo che non ci sia `steam_appid.txt`;
2. su `ubuntu-latest`: `game-ci/steam-deploy@v3` carica `out/windows` nel
   depot Windows con `releaseBranch` = variabile `STEAM_BETA_BRANCH`.

Segreti dell'utente: `STEAM_USERNAME` (account di build dedicato) e
`STEAM_CONFIG_VDF` (file `config/config.vdf` di steamcmd dopo l'accesso con
Steam Guard, codificato in base64). Variabili: `STEAM_APP_ID`,
`STEAM_DEPOT_WINDOWS`, `STEAM_BETA_BRANCH`. Il `config.vdf` **scade**: se il
flusso fallisce con un errore di accesso o "License expired", l'utente rifà
l'accesso con steamcmd e aggiorna il segreto (guida, sezione 8.4).

### 6.B A mano dal PC dell'utente (alternativa)

Dati nel file `.env` locale (mai nel repository): `STEAM_APP_ID`,
`STEAM_DEPOT_WINDOWS` (e `STEAM_DEPOT_LINUX` se previsto), `STEAM_BETA_BRANCH`.

```
npm run build (app/frontend) → npm run package (app/desktop)
      └─► out/windows + app_build.vdf (SetLive = ramo beta)
utente: steamcmd +login <account di build> +run_app_build <percorso>/app_build.vdf +quit
```

- Lo `steamcmd` lo lancia l'utente: serve il suo **account di build dedicato**
  (non quello principale) con password e Steam Guard, che non passano mai
  dalla conversazione.
- Prepara tu il pacchetto e il file `app_build.vdf` con il ramo beta già
  impostato.

In entrambi i casi: l'utente prova dal client Steam (Proprietà → Beta) e
annoti il BuildID che riporta in `docs/piano.md`.

## 7. Cosa resta all'umano (tempi Valve)

1. **Steam Direct**: identità, dati fiscali e bancari, quota per ogni gioco;
   tra il pagamento e l'uscita servono **30 giorni**.
2. **Pagina dello store**: descrizione, capsule, almeno 5 screenshot, trailer,
   tag, prezzo, questionario sui contenuti (inclusa la dichiarazione sull'uso
   di contenuti generati con IA). La pagina "Coming Soon" deve essere
   **pubblica almeno 2 settimane** prima dell'uscita.
3. **Revisione** di pagina e build: in genere 1–5 giorni lavorativi ciascuna.
4. **Ramo default**: dopo la prova sul ramo beta, Builds → imposta live sul
   default → pulsante di uscita.
5. Obiettivi, Auto-Cloud, compatibilità Steam Deck (richiesta di verifica).

## 8. Checklist di revisione (revisore)

- [ ] Impostazioni sicure della finestra (§2) — controllo automatico bloccante.
- [ ] Steam usato solo dal main via IPC con elenco degli obiettivi.
- [ ] Gioco funzionante senza Steam e nel browser.
- [ ] `npm run package` produce `out/windows` (e `out/linux` se deciso); nessun `steam_appid.txt`.
- [ ] `accessoSteam`: verifica del biglietto con identità e AppID, nessuna chiave nel client, test dei casi di errore.
- [ ] Controller e 1280×800 provati (descritto nel risultato del ticket).

## Fonti (consultate a novembre 2026)

- Steam Direct: https://partner.steamgames.com/steamdirect
- Steamworks, primi passi (steam_appid.txt): https://partner.steamgames.com/documentation/getting_started
- Caricamento con SteamPipe: https://partner.steamgames.com/doc/sdk/uploading
- @pipelab/steamworks.js: https://www.npmjs.com/package/@pipelab/steamworks.js
- ISteamUserAuth/AuthenticateUserTicket: https://partner.steamgames.com/doc/webapi/ISteamUserAuth
- game-ci/steam-deploy: https://github.com/game-ci/steam-deploy
