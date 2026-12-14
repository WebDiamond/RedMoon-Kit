---
name: marketplace-escrow
description: >
  Marketplace tra utenti con pagamento trattenuto fino alla consegna (flusso
  "escrow-like" tipo Vinted) su Firebase con Stripe Connect: onboarding dei
  venditori, pagamento alla piattaforma, attesa, rilascio al venditore con
  Transfer, sblocco automatico, contestazioni e rimborsi, webhook firmati e
  idempotenti, stati dell'ordine, commissioni, dati per DAC7 e sicurezza. Usala
  per qualsiasi task su pagamenti, ordini, venditori o rimborsi in un marketplace.
---

# Marketplace con pagamento trattenuto (escrow-like)

## 0. Avvertenze (da riportare sempre all'umano)

- **Non è un escrow in senso legale.** "Escrow" indica un servizio
  regolamentato e **Stripe non offre conti escrow**. Il sistema realizza un
  flusso *equivalente*: la piattaforma incassa, aspetta la consegna, poi paga il
  venditore. Nei testi dell'app non scrivere "escrow": usa "Pagamento protetto"
  o la formula decisa dall'umano.
- **DAC7:** il gestore della piattaforma raccoglie e verifica i dati dei
  venditori e li comunica ogni anno all'Agenzia delle Entrate. Il modello dati
  (§3) li predispone; la procedura di comunicazione è a cura dell'umano.
- Termini e condizioni, protezione acquirenti, resi, recesso e commissioni:
  testi da far validare a un consulente. Elencali in `notesForHuman`.
- Tutto lo sviluppo si fa con le **chiavi di test** di Stripe (`sk_test_…`).

## 1. Il flusso

```
Venditore: onboarding Stripe Connect (Express) ──► può vendere solo se "transfers" attivo

Acquirente paga ──► fondi sul saldo della PIATTAFORMA (ordine: paid)
        │
        ▼
Venditore spedisce (tracking) ──► shipped ──► delivered
        │
        ├─ acquirente conferma, oppure N giorni senza contestazioni
        │        └─► Transfer al venditore (prezzo − commissione) ──► completed
        │
        └─ acquirente contesta ──► disputed
                 ├─ a favore del venditore ──► Transfer ──► completed
                 └─ a favore dell'acquirente ──► Refund ──► refunded
```

Modello Stripe: **Connect con "separate charges and transfers"**, il caso
d'uso previsto da Stripe per trattenere i fondi finché la merce o il servizio
non è consegnato.

## 2. Stati dell'ordine

```ts
// app/backend/src/orders/stateMachine.ts — PURO, coperto da test
export const ORDER_TRANSITIONS = {
  created:   ["paid", "cancelled", "expired"],
  paid:      ["shipped", "refunded"],             // refunded: il venditore non spedisce entro il termine
  shipped:   ["delivered", "disputed"],
  delivered: ["completed", "disputed"],
  disputed:  ["completed", "refunded"],
  completed: [],
  refunded:  [],
  cancelled: [],
  expired:   [],
} as const;
export type OrderState = keyof typeof ORDER_TRANSITIONS;
export const canTransition = (from: OrderState, to: OrderState) =>
  (ORDER_TRANSITIONS[from] as readonly string[]).includes(to);
```

- Le transizioni avvengono **solo nel backend**, in una transazione che
  rilegge lo stato, e scrivono `orders/{id}/history`.
- Gli eventi esterni (pagamento, contestazione) arrivano **solo dai webhook**.

## 3. Modello dati

```
users/{uid}                    nome visualizzato, foto, valutazione media
users/{uid}/private/seller     stripeAccountId, canReceiveTransfers, dati fiscali DAC7
                               (nome/ragione sociale, codice fiscale o P.IVA, indirizzo,
                               data di nascita) — leggibili e scrivibili solo dal backend
listings/{id}                  sellerId, titolo, prezzo (centesimi), status: active|reserved|sold, foto
orders/{id}                    buyerId, sellerId, listingId,
                               amount, platformFee, sellerAmount (centesimi interi),
                               state, stripePaymentIntentId, stripeChargeId, stripeTransferId,
                               trackingCode, deliveredAt, releaseAfter (timestamp)
orders/{id}/history/{h}        from, to, by, at, reason
stripeEvents/{eventId}         idempotenza dei webhook
reviews/{orderId_role}         una recensione per parte, solo su ordini completed
```

Regole Firestore: i client **non scrivono** `orders`, `users/*/private`,
`stripeEvents`. Leggono un ordine solo `buyerId` e `sellerId`.

## 4. Codice di riferimento (Cloud Functions v2 + `stripe`)

```ts
// app/backend/src/payments/stripe.ts
import Stripe from "stripe";
import { defineSecret } from "firebase-functions/params";
export const STRIPE_SECRET = defineSecret("STRIPE_SECRET_KEY");
export const STRIPE_WEBHOOK_SECRET = defineSecret("STRIPE_WEBHOOK_SECRET");
export const stripe = () => new Stripe(STRIPE_SECRET.value());
```

### 4.1 Onboarding venditore

```ts
export const createSellerOnboarding = onCall({ secrets: [STRIPE_SECRET], region: "europe-west1" }, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Accesso richiesto");
  const uid = req.auth.uid;
  const ref = db.doc(`users/${uid}/private/seller`);
  let accountId = (await ref.get()).get("stripeAccountId") as string | undefined;
  if (!accountId) {
    const account = await stripe().accounts.create({
      type: "express",
      country: "IT",
      capabilities: { transfers: { requested: true } },
      metadata: { uid },
    });
    accountId = account.id;
    await ref.set({ stripeAccountId: accountId, canReceiveTransfers: false }, { merge: true });
  }
  const link = await stripe().accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${APP_URL}/venditore/onboarding?retry=1`,
    return_url: `${APP_URL}/venditore/onboarding/completato`,
  });
  return { url: link.url };
});
```

Il webhook `account.updated` aggiorna `canReceiveTransfers` (capability
`transfers` attiva). **Un annuncio si può pubblicare solo se `canReceiveTransfers` è vero.**

### 4.2 Acquisto

```ts
export const createCheckout = onCall({ secrets: [STRIPE_SECRET], region: "europe-west1" }, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Accesso richiesto");
  const { listingId } = z.object({ listingId: z.string().min(1) }).parse(req.data);
  const buyerId = req.auth.uid;

  // Prenota l'annuncio e crea l'ordine in transazione: niente doppie vendite
  const order = await db.runTransaction(async (tx) => {
    const lRef = db.doc(`listings/${listingId}`);
    const l = await tx.get(lRef);
    if (!l.exists || l.get("status") !== "active") throw new HttpsError("failed-precondition", "Annuncio non disponibile");
    if (l.get("sellerId") === buyerId) throw new HttpsError("failed-precondition", "Non puoi acquistare un tuo annuncio");
    const amount = l.get("price") as number;           // centesimi, dal DB: mai dal client
    const platformFee = computeFee(amount);             // funzione pura, testata
    const oRef = db.collection("orders").doc();
    tx.update(lRef, { status: "reserved" });
    tx.set(oRef, {
      buyerId, sellerId: l.get("sellerId"), listingId,
      amount, platformFee, sellerAmount: amount - platformFee,
      state: "created", createdAt: FieldValue.serverTimestamp(),
    });
    return { id: oRef.id, amount, title: l.get("title") as string };
  });

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: order.amount, product_data: { name: order.title } } }],
    payment_intent_data: { transfer_group: `order_${order.id}`, metadata: { orderId: order.id } },
    metadata: { orderId: order.id },
    success_url: `${APP_URL}/ordini/${order.id}?pagato=1`,
    cancel_url: `${APP_URL}/annunci/${listingId}`,
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,  // 30 minuti
  }, { idempotencyKey: `checkout_${order.id}` });
  return { url: session.url };
});
```

- La pagina di ritorno (`success_url`) **non** cambia lo stato: mostra
  "pagamento in verifica" finché il webhook non porta l'ordine a `paid`.
- Sessione scaduta (`checkout.session.expired`) → ordine `expired`, annuncio di nuovo `active`.

### 4.3 Webhook (firma + idempotenza)

```ts
export const stripeWebhook = onRequest(
  { secrets: [STRIPE_SECRET, STRIPE_WEBHOOK_SECRET], region: "europe-west1" },
  async (req, res) => {
    let event: Stripe.Event;
    try {
      event = stripe().webhooks.constructEvent(
        req.rawBody, req.header("stripe-signature") ?? "", STRIPE_WEBHOOK_SECRET.value(),
      );
    } catch {
      res.status(400).send("Firma non valida");
      return;
    }
    // Idempotenza: lo stesso evento può arrivare più volte
    const seen = db.doc(`stripeEvents/${event.id}`);
    const fresh = await db.runTransaction(async (tx) => {
      if ((await tx.get(seen)).exists) return false;
      tx.set(seen, { type: event.type, at: FieldValue.serverTimestamp() });
      return true;
    });
    if (fresh) await handleEvent(event);   // lavoro breve; il resto in trigger o coda
    res.status(200).send("ok");
  },
);

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object as Stripe.Checkout.Session;
      const pi = await stripe().paymentIntents.retrieve(s.payment_intent as string);
      await transition(s.metadata!.orderId, "paid", "webhook", {
        stripePaymentIntentId: pi.id,
        stripeChargeId: pi.latest_charge as string,
      });
      break;
    }
    case "checkout.session.expired": /* ordine expired + annuncio active */ break;
    case "account.updated":          /* aggiorna canReceiveTransfers */ break;
    case "charge.dispute.created":   /* contestazione bancaria: ordine disputed, avvisa l'umano */ break;
  }
}
```

### 4.4 Rilascio al venditore

```ts
/** Chiamata dalla conferma dell'acquirente o dallo sblocco automatico. */
export async function releaseToSeller(orderId: string, by: string) {
  const ref = db.doc(`orders/${orderId}`);
  const o = (await ref.get()).data()!;
  if (!["delivered", "disputed"].includes(o.state)) throw new Error("Stato non rilasciabile");
  if (o.stripeTransferId) return;                              // già pagato
  const seller = (await db.doc(`users/${o.sellerId}/private/seller`).get()).data()!;

  const transfer = await stripe().transfers.create({
    amount: o.sellerAmount,                                     // centesimi
    currency: "eur",
    destination: seller.stripeAccountId,
    source_transaction: o.stripeChargeId,                       // lega il transfer all'incasso
    transfer_group: `order_${orderId}`,
    metadata: { orderId },
  }, { idempotencyKey: `release_${orderId}` });                // mai due pagamenti

  await transition(orderId, "completed", by, { stripeTransferId: transfer.id });
  await db.doc(`listings/${o.listingId}`).update({ status: "sold" });
}
```

### 4.5 Sblocco automatico

```ts
export const autoRelease = onSchedule({ schedule: "every 60 minutes", region: "europe-west1", secrets: [STRIPE_SECRET] }, async () => {
  const due = await db.collection("orders")
    .where("state", "==", "delivered")
    .where("releaseAfter", "<=", Timestamp.now())
    .limit(100).get();
  for (const d of due.docs) {
    try { await releaseToSeller(d.id, "system:auto-release"); }
    catch (e) { logger.error("Rilascio automatico fallito", { orderId: d.id }); }
  }
});
```

`releaseAfter` = `deliveredAt` + N giorni (N nei requisiti, es. 2). Serve un
indice composto `state` + `releaseAfter`.

### 4.6 Rimborso

```ts
export async function refundBuyer(orderId: string, by: string, reason: string) {
  const o = (await db.doc(`orders/${orderId}`).get()).data()!;
  if (o.stripeTransferId) throw new Error("Già pagato al venditore: serve un intervento manuale");
  await stripe().refunds.create(
    { payment_intent: o.stripePaymentIntentId, metadata: { orderId } },
    { idempotencyKey: `refund_${orderId}` },
  );
  await transition(orderId, "refunded", by, { refundReason: reason });
  await db.doc(`listings/${o.listingId}`).update({ status: "active" });
}
```

## 5. Regole di sicurezza

- Importi **solo interi in centesimi**; commissione calcolata da una funzione
  pura con arrotondamento definito e coperta da test (es. 5% + 0,70 €, minimo 0,70 €).
- Prezzo letto dall'annuncio nel DB, **mai** dal client.
- Ogni chiamata a Stripe che sposta denaro usa una **idempotency key**
  derivata dall'ordine.
- Non si rilascia un pagamento se l'ordine è `disputed`, se esiste già un
  `stripeTransferId` o se il venditore non ha `canReceiveTransfers`.
- Contestazioni: solo l'acquirente apre (entro i termini dai requisiti), solo un
  amministratore decide. Ogni decisione va in `history`.
- Le chiavi Stripe stanno in Secret Manager; i log non contengono dati di
  pagamento né dati fiscali.
- Pianifica i **payout** della piattaforma tenendo conto dei transfer differiti
  (vedi documentazione Stripe su separate charges and transfers).

### 5.1 Frodi e abusi

- **Furto di account:** per il venditore, la modifica dell'IBAN avviene solo
  nell'onboarding ospitato da Stripe (mai un form nostro); per cambi di email o
  password chiedi una **riautenticazione recente** (`auth_time` del token
  entro 5 minuti) e manda una notifica all'indirizzo precedente. Consiglia
  all'umano l'**autenticazione a due fattori** per i venditori.
- **Carte rubate e card testing:** limite di tentativi di checkout per utente e
  per IP (contatore in transazione), App Check sulle callable di pagamento,
  Stripe Radar attivo (default) con 3D Secure lasciato a Stripe.
- **Chargeback:** l'acquirente può contestare con la banca anche dopo il
  rilascio. Conserva le **prove** per la risposta: tracciamento della
  spedizione, conferma di ricezione con data, messaggi tra le parti, foto. Il
  webhook `charge.dispute.created` porta l'ordine in `disputed` e avvisa un
  amministratore; un fondo di riserva o il ritardo del primo pagamento ai
  venditori nuovi riduce le perdite (decisione dell'umano).
- **Abusi tra utenti:** venditore che marca come spedito senza spedire (serve
  il tracciamento verificabile), acquirente che conferma e poi contesta,
  accordi per pagare **fuori dalla piattaforma** (segnala messaggi con IBAN,
  numeri di telefono o link di pagamento).
- **Nuovi venditori:** limiti di importo per i primi ordini e sblocco
  automatico più lungo, configurabili.
- **Webhook:** oltre alla firma e all'idempotenza, rispondi `2xx` solo dopo
  aver salvato l'evento; non fidarti dell'importo dei metadati, rileggi
  l'oggetto da Stripe se servono dati critici.

## 6. Test

- **Unitari:** macchina a stati (tutte le transizioni ammesse e vietate),
  calcolo della commissione (arrotondamenti, minimi), calcolo di `releaseAfter`.
- **Integrazione:** Stripe simulato (adattatore finto) + emulatore Firestore.
  Casi: doppio webhook (un solo cambio di stato), acquisto concorrente dello
  stesso annuncio (uno solo riesce), rilascio ripetuto (un solo transfer),
  rimborso dopo rilascio (rifiutato).
- **Manuale:** Stripe CLI in modalità test per i webhook
  (`stripe listen --forward-to …`) e le carte di test di Stripe.
