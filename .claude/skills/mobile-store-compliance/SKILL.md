---
name: mobile-store-compliance
description: >
  Requisiti per pubblicare un'app Expo su App Store e Google Play nel progetto
  kit: versioni minime (SDK, Xcode, target API), account ed eliminazione,
  login con Apple, contenuti degli utenti, pagamenti, privacy e permessi,
  interfaccia (safe area, edge-to-edge, tasto indietro, accessibilità),
  contenuti e metadati, tempi e account sviluppatore, flusso di rilascio con
  EAS e checklist prima dell'invio. Usala per ogni ticket mobile, per
  pianificare un'app per gli store e per revisionarne le PR.
---

# App mobile conformi ad App Store e Google Play

Le regole degli store cambiano più volte l'anno. Questa skill riporta lo stato
verificato a **novembre 2026**; per dubbi su un caso limite, fermati con
`blocked` o scrivilo in `notesForHuman`: la revisione la affronta l'umano.

## 0. Chi fa cosa

| Parte | Chi |
|---|---|
| Codice dell'app (`app/mobile/**`) | subagente mobile |
| API, regole, eliminazione dei dati lato server | subagente backend |
| Build EAS e invio a TestFlight / test interno di Play | fase di rilascio |
| Invio alla revisione Apple e promozione in produzione su Play | l'utente, dalle console degli store, dopo aver provato le build |
| Prima pubblicazione dell'app, schede degli store, screenshot, questionari (età, privacy, sicurezza dei dati), risposte ai revisori | **umano** |

## 1. Versioni minime (novembre 2026)

| Requisito | Valore | Conseguenza per noi |
|---|---|---|
| Expo SDK | **58** (React Native 0.88, pensato per iOS 27) | progetti nuovi su SDK 58; pacchetti con `npx expo install` |
| Apple | dal 28 aprile 2026 build con **Xcode 26 + SDK iOS 26** o successivi | le immagini EAS aggiornate lo rispettano: niente build locali con Xcode vecchi |
| Google Play | dal 31 agosto 2026 app nuove e aggiornamenti con **target API 36** (Android 16) | Expo lo imposta; non abbassarlo con `expo-build-properties` |
| Android 16 | edge-to-edge senza possibilità di disattivarlo; "indietro predittivo" attivo di default | §6 |

## 2. Account, accesso, eliminazione

- **Eliminazione dell'account dentro l'app** (Apple 5.1.1(v)) se l'app permette
  di crearne uno: un percorso visibile (Profilo → Elimina account) con conferma.
  Disattivare l'account non basta; vanno cancellati anche i contenuti che
  l'utente ha condiviso. Lato server: callable `deleteAccount` (Backend) che
  cancella dati, file Storage (skill `firebase-storage` §7) e utente Auth.
- **Google Play** chiede in più un **link web** per richiedere l'eliminazione
  senza installare l'app (`extra.accountDeletionUrl`, dichiarato in Play Console).
- **Login con terze parti → anche Sign in with Apple** (Apple 4.8): se c'è
  Google/Facebook come accesso principale, aggiungi `expo-apple-authentication`
  con **stessa evidenza** dei pulsanti esistenti. Solo email e password: non serve.
- Con Sign in with Apple, all'eliminazione **revoca i token** tramite la REST
  API di Apple (lo fa il Backend, che deve aver salvato il refresh token).
- **Account demo per i revisori** (credenziali nelle note di revisione, compilate
  dall'umano). I revisori provano anche l'eliminazione: prevedi un account demo
  ricreabile, o uno script del Backend che lo ripristina.

## 3. Contenuti degli utenti (chat, post, recensioni, foto, annunci)

Obbligatori su entrambi gli store, e Apple li ha resi più severi a ottobre 2026:
1. **filtro** dei contenuti inaccettabili prima della pubblicazione (lato server);
2. **segnalazione** di un contenuto o utente, con risposta in tempi brevi
   (coda di moderazione per un amministratore);
3. **blocco** di un utente: i suoi contenuti spariscono per chi lo blocca;
4. termini d'uso accettati alla registrazione, con tolleranza zero per abusi.
Modello dati e regole: skill `custom-app` (profilo social) e Backend.

## 4. Pagamenti

| Cosa si vende | Come |
|---|---|
| Contenuti o funzioni **digitali** usati nell'app (abbonamenti premium, monete di gioco, livelli) | **acquisti in-app** Apple e Google Play Billing (es. `react-native-iap` o RevenueCat), mai Stripe |
| **Beni fisici o servizi** fuori dall'app (marketplace, consegne, prenotazioni) | Stripe (skill `marketplace-escrow`) va bene |
| Link a pagamenti esterni per beni digitali | regole diverse per paese (UE, USA…): **decisione umana**, non implementarli di tua iniziativa |

Ricevute verificate dal Backend, mai fidarsi dello stato d'acquisto inviato dal client.

## 5. Privacy e permessi

- **Informativa privacy** raggiungibile dall'app (impostazioni) e dalle schede
  degli store (`extra.privacyPolicyUrl`).
- Le etichette privacy di Apple e la sezione **Sicurezza dei dati** di Play le
  compila l'umano: nel risultato del ticket elenca **quali dati** raccoglie la
  funzione e **quali SDK** aggiungi (Firebase Analytics, Crashlytics, mappe…).
- **Privacy manifest**: Apple chiede i motivi per le API "sensibili" usate anche
  dagli SDK; i moduli Expo li includono. Per librerie native di terzi verifica
  che abbiano il loro `PrivacyInfo.xcprivacy`, o aggiungi le voci in
  `ios.privacyManifests` di `app.config.ts`.
- **App Tracking Transparency** solo se tracci gli utenti tra app di aziende
  diverse (pubblicità mirata): di norma **non** serve, e allora nessun SDK
  pubblicitario.
- **Permessi chiesti nel momento in cui servono** (al tocco su "Scatta foto",
  non all'avvio), preceduti da una schermata che spiega il perché; se l'utente
  rifiuta, l'app continua a funzionare (es. scelta dalla galleria) e spiega
  come riattivarlo dalle impostazioni.
- Testi dei permessi (`NS…UsageDescription`, `cameraPermission`…) **concreti**:
  "Per fotografare fatture e documenti da registrare", non "Serve la fotocamera".
- Android: solo i permessi usati (`permissions`), gli altri in
  `blockedPermissions`. Posizione in background, SMS, registro chiamate,
  accesso a tutti i file, elenco delle app installate: **dichiarazione e
  revisione** di Google Play → serve l'approvazione dell'umano (il revisore
  li blocca).
- Notifiche: permesso chiesto nel contesto; niente notifiche promozionali senza
  consenso esplicito e disattivabile.

## 6. Interfaccia

- **Safe area** su ogni schermata (`react-native-safe-area-context`): niente
  contenuti sotto notch, Dynamic Island, barra di sistema o indicatore home.
- **Android edge-to-edge** obbligatorio: barre di sistema trasparenti, margini
  con gli inset; controlla schermate con tastiera (`KeyboardAvoidingView` o
  `react-native-keyboard-controller`).
- **Tasto indietro di Android**: con target API 36 il gesto "indietro
  predittivo" è attivo; usa la navigazione di Expo Router e `BackHandler` solo
  per casi particolari (es. modulo non salvato), e prova sia il gesto sia i tre
  pulsanti.
- **Tema chiaro e scuro** (`userInterfaceStyle: "automatic"`), contrasti
  leggibili in entrambi.
- **Testo scalabile**: rispetta la dimensione del carattere di sistema; niente
  testo tagliato fino al 200%.
- **Aree di tocco** ≥ 44×44 pt (iOS) / 48×48 dp (Android).
- **Accessibilità**: `accessibilityLabel` su icone e immagini significative,
  `accessibilityRole` sui controlli, ordine di lettura sensato (VoiceOver/TalkBack).
- **iPad**: se `supportsTablet: true`, layout che sfrutta lo schermo (Apple
  prova l'app anche su iPad); altrimenti `false`.
- **Stati completi**: caricamento, vuoto, errore con "Riprova", assenza di rete.
- **Niente "sito incapsulato"**: un'app che è solo una WebView del sito viene
  rifiutata per funzionalità minima; servono schermate native e funzioni da app
  (notifiche, fotocamera, uso offline…).
- **Niente segni di incompletezza**: testi segnaposto, "beta", "test",
  pulsanti che non fanno nulla, link rotti, crash all'avvio. Niente riferimenti
  ad altre piattaforme (es. "disponibile su Android" nell'app iOS).
- Convenzioni di piattaforma: tab in basso, schede modali chiudibili con gesto,
  selettori data/ora nativi.

## 7. Contenuti e metadati (compiti dell'umano, ma l'app deve essere coerente)

- **Classificazione per età**: Apple ha aggiornato il questionario (risposte
  dovute entro il 31 gennaio 2026); Google Play non accetta app senza
  classificazione. Contenuti dell'app e risposte devono coincidere.
- Screenshot reali dell'app (non mockup ingannevoli), nome e descrizione senza
  parole chiave di altri marchi.
- **UE**: per distribuire nell'Unione serve dichiarare lo stato di
  "commerciante" (Digital Services Act) in App Store Connect e Play Console.
- App per **bambini**: regole dedicate (niente pubblicità comportamentale,
  niente link esterni senza controllo dei genitori): solo se i requisiti lo
  dicono, con verifica umana.

## 8. Account sviluppatore e tempi

- Apple Developer Program (annuale) e Google Play Console (una tantum).
- **Google Play, account personale nuovo**: prima della produzione serve un
  **test chiuso con almeno 12 tester per 14 giorni consecutivi**, poi la
  richiesta di accesso alla produzione. Gli **account organizzazione** ne sono
  esenti: consiglialo all'umano (serve un numero D-U-N-S).
- Il **primo** pacchetto Android va caricato a mano in Play Console; dopo,
  `eas submit` usa l'account di servizio Google configurato in EAS.
- Apple: chiave API di App Store Connect configurata in EAS (`eas credentials`).

## 9. Rilascio nel kit

Procedura completa della fase di rilascio (configurazione, profili, build di
sviluppo, aggiornamenti rapidi, fallimenti): skill **`eas-release`**.

```
richiesta dell'utente ─► eas build --platform all --profile production --auto-submit
                            ├─► iOS: TestFlight
                            └─► Android: test interno di Play
utente: prova le build ─► dalle console: revisione Apple + produzione su Play
```

- `eas.json` e `app.config.ts` di riferimento in `examples/`:
  numeri di build gestiti da EAS (`appVersionSource: "remote"`,
  `autoIncrement`), canali `preview`/`production`, `runtimeVersion` con policy
  `fingerprint`.
- **Aggiornamenti OTA** (`eas update`): solo correzioni JavaScript compatibili
  con il binario; mai cambiare lo scopo dell'app o aggiungere funzioni
  sostanziali senza passare dalla revisione. Li decide l'utente.
- Il subagente mobile **non** esegue `eas build`, `eas submit`, `eas update`:
  li lancia la sessione principale, su richiesta dell'utente.

## 10. Checklist prima di ogni invio (la verifica il revisore)

- [ ] Login, registrazione, recupero password, **eliminazione account** funzionanti.
- [ ] Sign in with Apple presente se c'è un login social.
- [ ] Contenuti utenti: filtro, segnalazione, blocco.
- [ ] Beni digitali solo con acquisti in-app.
- [ ] Permessi: solo quelli usati, testi concreti, richiesta nel contesto, app usabile se negati.
- [ ] Informativa privacy e link di eliminazione account in `extra`.
- [ ] Safe area, edge-to-edge, tasto indietro, tema scuro, testo grande, iPad (se attivo).
- [ ] Nessun testo segnaposto, "beta", link rotti; stati di errore e offline.
- [ ] Nessun segreto in `app.config.ts`; token in `expo-secure-store`.
- [ ] Nel risultato del ticket: dati raccolti e SDK aggiunti (per i questionari privacy).

## 11. Controlli automatici del revisore

- `npm ci`, lint, test (jest-expo) nella sandbox.
- `npx expo config --type public`: `bundleIdentifier`/`package` validi, testi
  dei permessi iOS concreti (≥ 25 caratteri), nessun permesso Android
  soggetto a dichiarazione, nessuna chiave dall'aspetto segreto in `extra`,
  `runtimeVersion` se ci sono aggiornamenti OTA.
- `npx expo export` per iOS e Android: il bundle si genera.
- Revisione del modello con questa checklist.

## Fonti (consultate a novembre 2026)

- Expo SDK 58: https://expo.dev/changelog/sdk-58
- Apple, requisiti SDK: https://developer.apple.com/news/upcoming-requirements/
- Apple, eliminazione account: https://developer.apple.com/support/offering-account-deletion-in-your-app
- Apple, App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Google Play, target API: https://support.google.com/googleplay/android-developer/answer/11926878
- Google Play, test per account personali nuovi: https://support.google.com/googleplay/android-developer/answer/14151465
- Android 16, cambi di comportamento: https://developer.android.com/about/versions/16/behavior-changes-16
