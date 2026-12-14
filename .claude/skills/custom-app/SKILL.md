---
name: custom-app
description: >
  Modelli per applicazioni su misura di un singolo cliente nel progetto
  (PROJECT_TYPE = custom), su Firebase: gestionali custom a una sola azienda,
  marketplace tra utenti con pagamenti trattenuti fino alla consegna (tipo
  Vinted) tramite Stripe Connect, e app social (profili, follow, feed, like,
  chat, notifiche, moderazione). Copre requisiti del cliente, integrazioni con
  adattatori, import di dati, macchine a stati, webhook idempotenti, contatori
  e sicurezza. Usala per qualsiasi task quando PROJECT_TYPE = custom.
---

# App su misura (custom)

## 0. Prima di tutto: i requisiti del cliente

Ogni progetto custom ha nel repository il file **`docs/requisiti.md`**, scritto
e mantenuto dall'umano. Contiene il glossario, i processi, le regole di business,
i ruoli e le integrazioni. È la fonte di verità:
- leggilo **prima** di ogni task;
- se il ticket e `docs/requisiti.md` sono in contraddizione, fermati (`blocked`)
  e indica la contraddizione;
- non modificarlo: è fuori dal perimetro degli agenti.

Le parti di questa skill si applicano a seconda del tipo di app indicato nei requisiti.
Skill collegate: `marketplace-escrow` (pagamenti trattenuti), `maps-geolocation` (mappe, posizione, percorsi).

---

## 1. Base comune

### Struttura del codice
- Backend in `app/backend` diviso **per dominio** (`orders/`, `users/`,
  `catalog/`…), non per tipo di file.
- Ogni dominio ha: schemi Zod, servizio (logica pura testabile), Function
  (parte HTTP o callable) e test.
- Endpoint `GET /api/health` che risponde `200`.

### Macchine a stati
Ordini, pratiche, richieste e segnalazioni hanno **stati espliciti** e
**transizioni ammesse** definite in un unico punto:

```ts
// app/backend/src/orders/stateMachine.ts — PURO, coperto da test
export const ORDER_TRANSITIONS = {
  created:   ["paid", "cancelled"],
  paid:      ["shipped", "refunded"],
  shipped:   ["delivered", "disputed"],
  delivered: ["completed", "disputed"],
  disputed:  ["completed", "refunded"],
  completed: [],
  refunded:  [],
  cancelled: [],
} as const;
export type OrderState = keyof typeof ORDER_TRANSITIONS;
export function canTransition(from: OrderState, to: OrderState): boolean {
  return (ORDER_TRANSITIONS[from] as readonly string[]).includes(to);
}
```

- Le transizioni avvengono **solo nel backend**, dentro una transazione che
  rilegge lo stato attuale.
- Ogni transizione scrive una riga di **storico** (`orders/{id}/history`).
- Le regole Firestore vietano ai client di scrivere il campo `state`.

### Integrazioni: sempre dietro un adattatore
Ogni sistema esterno (pagamenti, corrieri, fatturazione elettronica, ERP, email)
ha un'interfaccia e due implementazioni: quella reale e quella finta per i test.

```ts
export interface ShippingProvider {
  createLabel(input: LabelInput): Promise<{ trackingCode: string; labelUrl: string }>;
  trackingStatus(code: string): Promise<"in_transit" | "delivered" | "exception">;
}
```

- Le chiavi stanno in Secret Manager (`defineSecret`), mai nel codice.
- Timeout e nuovi tentativi espliciti; errori del fornitore tradotti in errori
  del dominio.
- **Fatturazione elettronica italiana:** sempre tramite un provider con API
  (intermediario accreditato), mai inviando direttamente allo SdI.

### Import di dati (Excel/CSV)
- Funzione di import che **valida ogni riga** con Zod e restituisce un rapporto
  degli errori: riga, campo, motivo.
- Modalità "prova" (solo validazione) prima dell'import vero.
- Import idempotente: una chiave naturale (codice articolo, partita IVA) evita
  i duplicati.
- Validazioni italiane: partita IVA (11 cifre con carattere di controllo),
  codice fiscale, CAP, provincia, IBAN.

### Avvio senza configurazione
Come negli altri profili: niente errori senza configurazione Firebase e
`window.__APP_READY__ = true` dopo il primo render.

---

## 2. Gestionale custom (una sola azienda)

- Niente `organizations/{orgId}`: i dati stanno in collezioni di primo livello.
- Ruoli definiti in `docs/requisiti.md`, salvati in `users/{uid}.role` e
  verificati in regole e Function (preferibilmente come custom claims).
- Le **regole di business del cliente** diventano funzioni pure con un test
  per ciascuna regola citata nei requisiti.
- Report e stampe: generazione lato backend (PDF/CSV) con dati filtrati per ruolo.

### Uso solo interno (dipendenti di un'azienda)
- **Niente registrazione pubblica:** gli account li crea un amministratore
  (invito), oppure l'accesso è consentito solo con l'account aziendale (Google
  o Microsoft) del dominio indicato nei requisiti.
- Il vincolo si applica **lato server** con una blocking function di Firebase
  Auth (`beforeUserCreated` / `beforeUserSignedIn`) che rifiuta le email fuori
  dal dominio o non presenti tra gli invitati. Il controllo nel frontend da solo
  non basta.
- Un utente disattivato (`users/{uid}.active = false`) perde subito l'accesso:
  regole e Function lo verificano, e il backend revoca i token di sessione.
- App Check attivo per ridurre l'uso delle API da fuori dall'app.
- Registro delle operazioni (audit log) per le azioni su dati sensibili e per
  la gestione degli utenti.
- Per tutto ciò che è comune ai gestionali (liste paginate, ricerca, moduli,
  formati it-IT, audit log) valgono le stesse convenzioni di `saas-gestionale`,
  senza la parte multi-azienda.

---

## 3. Marketplace tra utenti con pagamento trattenuto (escrow, tipo Vinted)

> **Implementazione completa con codice:** skill `marketplace-escrow`. Qui sotto il riassunto.

### Attenzione legale (da riportare all'umano, non da risolvere nel codice)
- "Escrow" ha un significato legale preciso: **Stripe non fornisce servizi di
  escrow**, ma permette flussi *simili* in cui la piattaforma attende prima di
  pagare il venditore. Nei testi dell'app non chiamarlo "escrow": usa
  "pagamento protetto" o simili, da far validare all'umano.
- La piattaforma è soggetta agli obblighi **DAC7**: raccolta e verifica dei
  dati dei venditori e comunicazione annuale all'Agenzia delle Entrate. I dati
  vanno modellati fin da subito (vedi sotto).
- Termini e condizioni, politica di reso, diritto di recesso e DSA richiedono
  un consulente: elencali in `notesForHuman`, non inventarli.

### Pagamenti: Stripe Connect con "separate charges and transfers"
È il modello indicato da Stripe quando bisogna **trattenere i fondi finché la
merce non è consegnata**:

1. **Venditore:** onboarding su un account Connect (Express), con la verifica
   d'identità fatta da Stripe. Salva `users/{uid}.stripeAccountId` e lo stato
   dell'onboarding, aggiornato tramite webhook `account.updated`.
2. **Acquisto:** l'acquirente paga **alla piattaforma** (Checkout o Payment
   Intent sul conto della piattaforma). Ordine `created` → `paid` tramite
   webhook, mai dal client.
3. **Attesa:** i fondi restano nel saldo della piattaforma. Ordine `shipped`
   (codice di tracciamento) → `delivered`.
4. **Rilascio:** alla conferma dell'acquirente, o in automatico dopo N giorni
   dalla consegna senza contestazioni (N nei requisiti), la piattaforma crea un
   **Transfer** verso l'account del venditore per l'importo meno la commissione,
   indicando l'addebito originale come `source_transaction`. Ordine → `completed`.
5. **Contestazione:** `disputed` blocca il rilascio; si risolve con `completed`
   (transfer) oppure `refunded` (rimborso all'acquirente, nessun transfer).
6. **Pagamenti al venditore:** con transfer differiti, i payout automatici del
   conto della piattaforma vanno pianificati con attenzione (vedi documentazione
   Stripe sui payout con separate charges and transfers).

### Webhook Stripe: le regole d'oro
- Endpoint dedicato che **verifica la firma** (`stripe.webhooks.constructEvent`
  con il body grezzo e il segreto del webhook).
- **Idempotenza:** salva `stripeEvents/{event.id}` in una transazione; se esiste
  già, rispondi 200 senza rifare nulla.
- Rispondi in fretta (entro pochi secondi); il lavoro pesante va in una coda o
  in un trigger Firestore.
- Lo stato dell'ordine cambia **solo** in risposta ai webhook o alle azioni del
  backend, mai per un redirect del browser.
- Tutti gli importi sono **interi in centesimi**: niente numeri decimali per il denaro.

### Dati minimi (anche per DAC7)
```
users/{uid}                       profilo pubblico (nome visualizzato, foto, valutazione)
users/{uid}/private/kyc           dati fiscali venditore — leggibili solo dal backend
listings/{id}                     annuncio: sellerId, prezzo (centesimi), stato, foto
orders/{id}                       buyerId, sellerId, listingId, importi, state, stripe ids
orders/{id}/history/{h}           transizioni
reviews/{id}                      solo dopo un ordine completed, una per ordine e per parte
stripeEvents/{eventId}            idempotenza webhook
```

### Sicurezza specifica
- Un utente non può comprare un proprio annuncio; un annuncio venduto non è più acquistabile
  (controllo in transazione).
- Prezzo e commissione si calcolano **nel backend** partendo dall'annuncio, mai
  dal valore inviato dal client.
- Le foto si caricano su Storage con regole su dimensione e tipo; i metadati
  EXIF (che possono contenere la posizione) vanno rimossi.

---

## 4. App social

### Modello dati
```
users/{uid}                          profilo pubblico
users/{uid}/private/settings         email, preferenze, notifiche (solo proprietario)
follows/{followerId_followedId}      un documento per relazione (id deterministico = no duplicati)
posts/{postId}                       authorId, testo, media, createdAt, likeCount, commentCount, visibility
posts/{postId}/likes/{uid}           un like per utente (id = uid)
posts/{postId}/comments/{id}
feeds/{uid}/items/{postId}           feed precalcolato (fan-out in scrittura)
chats/{chatId}                       members: [uid, uid], lastMessageAt
chats/{chatId}/messages/{id}
reports/{id}                         segnalazioni di contenuti o utenti
blocks/{blockerId_blockedId}
```

### Regole di progetto
- **Contatori** (like, follower): aggiornati da trigger o Function con
  `FieldValue.increment`, mai scritti dal client. Per post molto popolari usa
  contatori distribuiti (più documenti "shard" sommati in lettura).
- **Feed:** fan-out in scrittura (alla pubblicazione si copia un riferimento nei
  feed dei follower) tramite trigger, a lotti. Per account con moltissimi follower
  passa al fan-out in lettura: indicalo come limite nei requisiti.
- **Chat:** solo i membri leggono e scrivono (`request.auth.uid in resource.data.members`);
  paginazione dei messaggi; niente modifica dei messaggi altrui.
- **Notifiche:** FCM inviate dal backend; rispettare le preferenze dell'utente.
- **Blocchi:** un utente bloccato non vede i contenuti di chi l'ha bloccato e
  non può scrivergli. Da applicare nelle query **e** nelle regole o Function.
- **Moderazione e segnalazioni:** ogni contenuto è segnalabile; lo stato della
  segnalazione segue una macchina a stati. I contenuti rimossi diventano
  `hidden`, non vengono cancellati subito. Gli obblighi di legge sulla
  moderazione (DSA) vanno in `notesForHuman`.
- **Privacy:** export e cancellazione dell'account (con i suoi contenuti) come
  Story dedicate; foto senza EXIF; profili privati se previsti dai requisiti.

### Prestazioni
- Ogni lista è paginata a cursore; niente query senza `limit`.
- Indici in `firestore.indexes.json` per ogni query composta.
- Le immagini si ridimensionano lato backend (es. estensione Resize Images o
  Function) e il frontend usa le miniature.

---

## 5. App mobile

Questo profilo produce **web app** (React). Se i requisiti chiedono un'app
nativa per gli store, fermati e segnalalo (`blocked`): servirebbe un profilo
Expo dedicato. Le skill `expo-mobile`, `firebase-mobile` e `security-expo-mobile`
esistono ma non sono ancora integrate nel kit.
