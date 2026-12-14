---
name: eas-release
description: >
  Compilare le app Expo (Android e iOS) sul servizio online di Expo (EAS
  Build) e pubblicarle, solo quando l'utente lo chiede: configurazione una
  tantum di progetto e credenziali, profili di build, build di produzione con
  invio a TestFlight e al test interno di Google Play, pubblicazione al
  pubblico, build di sviluppo, aggiornamenti rapidi (EAS Update), fallimenti
  e passi che restano all'utente. Usala per ogni rilascio dell'app mobile.
---

# Build e pubblicazione mobile con EAS

Comandi e opzioni verificati con `eas-cli` 27 (novembre 2026).

## 0. Come funziona

- La compilazione avviene **sui server di Expo**: per iOS serve un Mac, che
  Expo fornisce. Si invia il codice e si ricevono i link alle build.
- **Ogni comando di questa skill parte solo su richiesta esplicita
  dell'utente in chat** ("compila l'app", "pubblica sugli store"). Mai di
  iniziativa, mai dentro un'altra attività.
- L'accesso a Expo lo fa l'utente una volta sul suo PC (`npx eas-cli login`):
  i comandi usano la sua sessione. Mai chiedere o scrivere password o token.
- Si parte sempre da `app/mobile/` di `main`, aggiornato e già revisionato.

## 1. Configurazione una tantum (la fa l'utente, dal suo PC)

Tutti i passi con password, verifica in due passaggi o file di chiavi li fa
l'utente nel suo terminale; Claude prepara la configurazione del progetto
(`eas.json`, `app.config.ts`) e spiega i passi. Le chiavi si caricano **sui
server di Expo** con `eas credentials`: non stanno nel repository né in file
che Claude legge.

Account (a pagamento): Apple Developer Program, Google Play Console, più un
account Expo (gratuito).

```bash
cd app/mobile
npx eas-cli login            # account Expo dell'utente
npx eas-cli init             # collega il progetto: scrive extra.eas.projectId
npx eas-cli credentials      # interattivo, lo lancia l'utente
```

Con `eas credentials` l'utente sceglie:
- **Android → keystore**: lo genera e lo custodisce EAS (consigliato);
- **Android → Google Service Account Key**: il file JSON di un account di
  servizio (Google Cloud → IAM → Account di servizio → Chiavi → JSON), invitato
  in Play Console → *Utenti e autorizzazioni* con il permesso di rilasciare
  per quell'app;
- **iOS → certificati e profili**: li crea e custodisce EAS (accesso con
  l'Apple ID dell'utente);
- **iOS → App Store Connect API Key**: App Store Connect → *Utenti e accessi →
  Integrazioni → API App Store Connect* → chiave con ruolo *App Manager*; il
  file `.p8` si scarica una sola volta, servono anche *Key ID* e *Issuer ID*.

Dopo il caricamento l'utente può cancellare i file JSON e `.p8` dal PC (o
conservarli in un posto sicuro fuori dal progetto).

Requisiti lato store (dettagli in `mobile-store-compliance` §8):
- app creata in App Store Connect (il suo id numerico va in `eas.json` →
  `submit.production.ios.ascAppId`, non è un segreto);
- app creata in Play Console e **primo pacchetto caricato a mano** (Google
  accetta gli invii automatici solo dal secondo in poi): Claude lancia una
  build Android, l'utente scarica il file `.aab` dal link della build e lo
  carica nel test interno.

## 2. Profili (`app/mobile/eas.json`)

Riferimento in `mobile-store-compliance/examples/eas.json`.

| Profilo | A cosa serve | Distribuzione |
|---|---|---|
| `development` | **build di sviluppo**: come Expo Go ma con i moduli nativi dell'app; si collega all'anteprima locale | interna (link/QR di Expo) |
| `preview` | versione di prova completa, senza server di sviluppo | interna |
| `production` | versione per gli store | TestFlight / test interno di Play |

- `appVersionSource: "remote"` + `autoIncrement`: i numeri di build li
  gestisce EAS. La versione visibile (`version` in `app.config.ts`) la cambia
  il subagente mobile solo se la Story lo chiede.
- iOS con distribuzione interna: i telefoni di prova vanno registrati una
  volta (`eas device:create`, lo fa l'umano).

## 3. Build di produzione (su richiesta)

Prima di partire: `git checkout main && git pull`, test verdi, `version` in
`app.config.ts` più alta dell'ultima pubblicata se si va verso gli store.

```bash
cd app/mobile && npm ci
npx eas-cli build --platform all --profile production --non-interactive --no-wait --auto-submit --json
```

- `--no-wait`: le build durano 10–30 minuti; riporta all'utente i link
  `https://expo.dev/builds/<id>` e non restare in attesa.
- `--auto-submit`: a build finita EAS la invia a **TestFlight** e al **test
  interno** di Play (profilo `submit.production`).
- Annota la build in `docs/piano.md` (sezione Rilasci).

L'utente **prova le build** dal telefono prima di qualsiasi pubblicazione.

## 3-bis. Pubblicazione al pubblico (su richiesta)

Solo dopo che l'utente ha provato le build e scrive esplicitamente di
pubblicare. Due strade, da proporre all'utente:

| Store | Dalla console (consigliato le prime volte) | Da riga di comando |
|---|---|---|
| Google Play | Play Console → Test interno → **Promuovi** a Produzione | — (la promozione non è un comando di `eas-cli`) |
| App Store | App Store Connect → nuova versione → seleziona la build → **Invia per la revisione** | — |

- **Note di rilascio**: tienile in `app/mobile/store/novita.json`
  (`{"default": "...", "it": "...", "it-IT": "..."}`) e incollale nelle console.
- **Ogni pubblicazione richiede una `version` nuova** in `app.config.ts`:
  Apple rifiuta una versione già uscita.
- Restano all'utente: prima pubblicazione (schede, screenshot, questionari,
  primo pacchetto Android caricato a mano), risposte ai revisori, rilasci
  graduali, ritiro di una versione.

## 4. Build di sviluppo (su richiesta)

Serve quando l'app usa moduli nativi non inclusi in Expo Go (la pagina
dell'anteprima locale lo ricorda). La si lancia solo su richiesta dell'utente:

```bash
eas build --platform android --profile development --non-interactive --no-wait --json
eas build --platform ios --profile development --non-interactive --no-wait --json
```

Installata sul telefono, si collega all'anteprima locale (`exp://<IP del PC>:8081`)
come farebbe Expo Go. Va rifatta solo quando cambiano i moduli nativi.

## 5. Aggiornamenti rapidi (EAS Update) — solo su richiesta

```bash
npx eas-cli update --channel production --message "S42: corregge il totale" --non-interactive
npx eas-cli update:rollback        # torna alla versione precedente
```

- Arrivano agli utenti senza passare dagli store, ma **solo** per modifiche
  JavaScript compatibili con il binario installato (`runtimeVersion` con
  policy `fingerprint`: se cambia il codice nativo serve una build).
- Le regole degli store vietano di cambiare lo scopo dell'app o aggiungere
  funzioni sostanziali così: usalo solo per correzioni urgenti e solo dopo
  conferma esplicita dell'utente.

## 6. Fallimenti

| Dove | Cosa fare |
|---|---|
| `npm ci` in `app/mobile` | correggi o apri una Story di correzione, non compilare |
| `eas build` rifiutata subito (configurazione, credenziali, accesso) | riporta all'utente le ultime righe del log **senza segreti** e cosa manca (§1) |
| Build fallita più tardi sui server Expo | l'utente trova l'errore nel link della build; si apre una Story di correzione |
| Invio allo store rifiutato (versione già usata, primo pacchetto Android non caricato) | cause tipiche in `mobile-store-compliance` §8 |

Mai riprovare lo stesso commit senza modifiche; mai `--clear-cache` o
`eas credentials` senza che l'utente lo chieda.

## 7. Divieti

- Mai `eas login`, `eas credentials`, `eas device:create` al posto
  dell'utente; mai pubblicare, compilare o aggiornare senza una sua richiesta
  esplicita in questa conversazione.
- Mai stampare o salvare token di Expo, nel repository o in `eas.json`.
