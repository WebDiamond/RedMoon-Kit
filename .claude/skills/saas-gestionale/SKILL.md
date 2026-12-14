---
name: saas-gestionale
description: >
  Modelli per gestionali SaaS multi-azienda (multi-tenant) su Firebase nel
  progetto: organizzazioni e ruoli, struttura dei dati Firestore, regole
  di sicurezza per tenant, operazioni atomiche nelle Cloud Functions (es.
  movimenti di magazzino), audit log, liste paginate, ricerca, moduli, export
  CSV e formati italiani. Usala per qualsiasi task di gestionale quando
  PROJECT_TYPE = saas.
---

# Gestionali SaaS su Firebase

## 1. Modello multi-azienda (multi-tenant)

Ogni cliente è un'**organizzazione**. Tutti i dati di business stanno sotto
l'organizzazione: è il modo più semplice per isolarli con le regole.

```
organizations/{orgId}
  name, plan, createdAt
  members/{uid}            role: "owner" | "admin" | "operator" | "viewer"
  products/{productId}
  stockMovements/{movementId}
  customers/{customerId}
  auditLog/{entryId}       (scritto solo dal backend)
users/{uid}
  displayName, email, orgIds: string[], defaultOrgId
```

### Campi obbligatori su ogni documento di business

| Campo | Valore |
|---|---|
| `createdAt`, `updatedAt` | `serverTimestamp()` |
| `createdBy`, `updatedBy` | `uid` dell'utente |
| `deletedAt` | `null`, oppure timestamp per la cancellazione logica (niente cancellazioni fisiche) |

### Ruoli

| Ruolo | Può |
|---|---|
| owner | tutto, compresi fatturazione e cancellazione dell'organizzazione |
| admin | gestire i membri e tutti i dati |
| operator | creare e modificare i dati operativi (prodotti, movimenti) |
| viewer | solo lettura |

L'interfaccia nasconde le azioni non consentite, ma il **controllo vero** sta
nelle regole e nel backend.

## 2. Regole Firestore (modello)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function signedIn() { return request.auth != null; }
    function member(orgId) {
      return signedIn() && exists(/databases/$(db)/documents/organizations/$(orgId)/members/$(request.auth.uid));
    }
    function role(orgId) {
      return get(/databases/$(db)/documents/organizations/$(orgId)/members/$(request.auth.uid)).data.role;
    }
    function canWrite(orgId) { return member(orgId) && role(orgId) in ['owner', 'admin', 'operator']; }

    match /organizations/{orgId} {
      allow read: if member(orgId);
      allow write: if false;                       // solo backend

      match /members/{uid} {
        allow read: if member(orgId);
        allow write: if false;                     // solo backend (inviti)
      }
      match /auditLog/{entry} {
        allow read: if member(orgId) && role(orgId) in ['owner', 'admin'];
        allow write: if false;
      }
      match /stockMovements/{id} {
        allow read: if member(orgId);
        allow write: if false;                     // solo Function: aggiorna anche la giacenza
      }
      // ATTENZIONE: se più "match" corrispondono, basta che UNO consenta l'accesso.
      // Per questo il caso generico esclude esplicitamente le collezioni riservate.
      match /{collection}/{docId} {
        function reserved() { return collection in ['members', 'auditLog', 'stockMovements']; }
        allow read: if member(orgId);
        allow create, update: if !reserved() && canWrite(orgId)
          && request.resource.data.updatedBy == request.auth.uid;
        allow delete: if false;                    // cancellazione logica
      }
    }
    match /users/{uid} {
      allow read, write: if signedIn() && request.auth.uid == uid;
    }
  }
}
```

Ogni modifica alle regole va accompagnata da test con l'emulatore
(`@firebase/rules-unit-testing`): un membro legge, un estraneo no, un viewer non scrive.

## 3. Backend: operazioni atomiche nelle Cloud Functions

Tutto ciò che tocca più documenti o richiede invarianti va in una Function
callable con transazione. Esempio: movimento di magazzino.

```ts
// app/backend/src/stock/recordMovement.ts
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { z } from "zod";

const Input = z.object({
  orgId: z.string().min(1),
  productId: z.string().min(1),
  type: z.enum(["in", "out"]),
  quantity: z.number().int().positive().max(1_000_000),
  note: z.string().max(500).optional(),
});

export const recordMovement = onCall({ region: "europe-west1" }, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Accesso richiesto");
  const input = Input.safeParse(req.data);
  if (!input.success) throw new HttpsError("invalid-argument", "Dati non validi");
  const { orgId, productId, type, quantity, note } = input.data;
  const db = getFirestore();
  const uid = req.auth.uid;

  const member = await db.doc(`organizations/${orgId}/members/${uid}`).get();
  if (!member.exists || !["owner", "admin", "operator"].includes(member.get("role"))) {
    throw new HttpsError("permission-denied", "Permessi insufficienti");
  }

  return db.runTransaction(async (tx) => {
    const ref = db.doc(`organizations/${orgId}/products/${productId}`);
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get("deletedAt")) throw new HttpsError("not-found", "Prodotto inesistente");
    const current = snap.get("stock") as number;
    const next = type === "in" ? current + quantity : current - quantity;
    if (next < 0) throw new HttpsError("failed-precondition", "Giacenza insufficiente");

    const mvRef = db.collection(`organizations/${orgId}/stockMovements`).doc();
    tx.update(ref, { stock: next, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.set(mvRef, { productId, type, quantity, note: note ?? null, stockAfter: next,
      createdAt: FieldValue.serverTimestamp(), createdBy: uid });
    tx.set(db.collection(`organizations/${orgId}/auditLog`).doc(), {
      action: "stock.movement", target: productId, by: uid, at: FieldValue.serverTimestamp(),
      details: { type, quantity },
    });
    return { movementId: mvRef.id, stock: next };
  });
});
```

Regole per il backend:
- Validazione con Zod, controllo del ruolo **dentro** la Function, transazioni
  per le invarianti (giacenza mai negativa, numerazioni progressive).
- Errori con `HttpsError` e messaggi in italiano, senza dettagli interni.
- Endpoint `GET /api/health` → `200 {"ok":true}`.
- Regione delle Functions: `europe-west1`, salvo indicazioni diverse.

## 4. Frontend: pagine tipiche

### Liste paginate

- Paginazione a cursore: `orderBy` + `limit(25)` + `startAfter(lastDoc)`. Niente offset.
- Escludi sempre i cancellati: `where("deletedAt", "==", null)`.
- Ogni query composta richiede un indice: aggiungilo in `firestore.indexes.json`
  (fa parte del perimetro backend: se lavori sul frontend, segnalalo nel risultato).

### Ricerca

Firestore non ha la ricerca full-text: salva un campo normalizzato
(`nameLower`, senza accenti) e usa la ricerca per prefisso:

```ts
query(col, where("nameLower", ">=", q), where("nameLower", "<=", q + ""), limit(20))
```

### Moduli

- React Hook Form + Zod. Gli **schemi Zod** sono gli stessi lato client e
  server: tienili identici e testali.
- Disabilita il pulsante durante l'invio; mostra gli errori campo per campo.

### Formati italiani

```ts
const euro = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const data = new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short" });
```

### Export CSV

Generalo lato client dai dati già caricati, con separatore `;` (Excel italiano)
e BOM UTF-8 (`"﻿"`) per gli accenti.

### Organizzazione attiva

Un contesto React (`OrgContext`) contiene `orgId` e `role` correnti. Tutte le
query e le chiamate passano dall'`orgId` del contesto, mai da un valore scritto
nell'URL senza verifica.

## 5. Avvio senza configurazione (obbligatorio)

Il controllo automatico del revisore avvia la build senza variabili
Firebase. L'app non deve andare in errore: mostra una pagina "Configurazione
mancante" e imposta il segnale di prontezza dopo il primo render:

```ts
(window as unknown as { __APP_READY__?: boolean }).__APP_READY__ = true;
```

## 6. Dati personali

- Raccogli solo i dati necessari.
- Prevedi l'export e la cancellazione dei dati di un utente, che diventano Story
  dedicate quando richieste.
- Niente dati personali nei log delle Functions.
