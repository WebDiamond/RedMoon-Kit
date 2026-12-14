---
name: firebase-functions-backend
description: >
  Backend del progetto su Firebase: Cloud Functions v2 in Node.js 22 e
  TypeScript, con un'API Express montata in una Function (rotte /api/**),
  callable per le operazioni interne all'app, trigger e funzioni pianificate,
  Firestore Admin con repository tipizzati, Firebase Auth (verifica del token,
  ruoli con custom claims), validazione Zod, errori uniformi, limiti di uso,
  segreti, log e test con gli emulatori. È la variante Firebase della skill
  nodejs-express-nosql: usala per qualsiasi task di backend in app/backend.
---

# Backend Firebase: Cloud Functions v2 + Firestore

> Codice di questa skill verificato con firebase-functions 7.4, firebase-admin
> 14.5, Express 5.3 e Zod 4.6: compila in modalità `strict` e l'app risponde
> correttamente su `/api/health` (200), rotte protette senza token o con token
> non valido (401) e rotte inesistenti (404).

Stessa architettura **feature-based** di `nodejs-express-nosql` (ApiError,
asyncHandler, middleware di errore, validazione Zod, guardie su autenticazione e
ruoli), con queste sostituzioni:

| In `nodejs-express-nosql` | Nel kit |
|---|---|
| server Express su una porta (`app.listen`) | app Express **dentro una Function** `api` (`onRequest`) |
| MongoDB + Mongoose | **Firestore** (Admin SDK) con repository tipizzati |
| JWT propri + bcrypt + refresh token | **Firebase Auth**: verifica dell'ID token, ruoli in custom claims |
| `.env` + dotenv | `defineSecret` / `defineString` (Secret Manager) |
| `express-rate-limit` in memoria | **App Check** + limiti per utente su Firestore (§8) |
| Multer + disco | **Firebase Storage** (upload dal client con regole, elaborazione nei trigger) |
| Redis | in genere non serve; cache in memoria per istanza solo per dati pubblici |
| Docker, PM2, Railway… | deploy con `firebase deploy` dalla fase di rilascio |

## 1. Struttura

```
app/backend/
├── package.json            # "main": "lib/index.js", engines.node "22", script lint/test/build
├── tsconfig.json           # rootDir "src", outDir "lib", module NodeNext, strict
│                           #   (rootDir esplicito: obbligatorio con TypeScript 6)
├── .env.example            # SOLO nomi delle variabili e dei segreti, mai valori
└── src/
    ├── index.ts            # esporta TUTTE le Function (api, callable, trigger, schedule)
    ├── config/
    │   ├── options.ts      # setGlobalOptions (regione, limiti)
    │   └── firebase.ts     # initializeApp una sola volta, db, auth, storage
    ├── http/
    │   ├── app.ts          # app Express (rotte /api/**)
    │   └── middleware/     # error, validate, auth, roles, rateLimit
    ├── utils/              # ApiError, asyncHandler, toHttpsError
    ├── features/
    │   └── products/
    │       ├── product.schema.ts      # Zod (condiviso con il frontend se serve)
    │       ├── product.repository.ts  # unico punto che tocca Firestore
    │       ├── product.service.ts     # logica pura + transazioni
    │       ├── product.routes.ts      # rotte REST (se servono)
    │       ├── product.callable.ts    # callable (se servono)
    │       └── product.test.ts
    ├── triggers/           # onDocumentWritten, onObjectFinalized…
    └── schedules/          # onSchedule
```

## 2. Configurazione

```ts
// src/config/options.ts — importato per primo da index.ts
import { setGlobalOptions } from "firebase-functions/options";
setGlobalOptions({ region: "europe-west1", maxInstances: 10, memory: "512MiB", timeoutSeconds: 60 });
```

```ts
// src/config/firebase.ts
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
if (getApps().length === 0) initializeApp();
export const db = getFirestore();
export const auth = getAuth();
```

**Import:** con `firebase-functions` ≥ 6 si usa `firebase-functions/https`,
`/firestore`, `/scheduler`, `/storage`, `/params`, `/logger`. I percorsi con `/v2`
(es. `firebase-functions/v2/https`), usati in alcuni esempi delle altre skill,
sono equivalenti: in un progetto usa sempre **lo stesso stile**.

## 3. API REST: Express dentro una Function

```ts
// src/http/app.ts
import express from "express";
import helmet from "helmet";
import { productRoutes } from "../features/products/product.routes";
import { errorMiddleware } from "./middleware/error";

export const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "1mb" }));

// Hosting riscrive /api/** sulla Function "api": il percorso arriva completo
app.get("/api/health", (_req, res) => res.status(200).json({ ok: true }));
app.use("/api/products", productRoutes);

app.use((_req, res) => res.status(404).json({ success: false, message: "Risorsa non trovata" }));
app.use(errorMiddleware);                                    // sempre per ultimo
```

```ts
// src/index.ts
import "./config/options";
import { onRequest } from "firebase-functions/https";
import { app } from "./http/app";
export const api = onRequest({ cors: false }, app);         // stessa origine tramite Hosting: niente CORS
export * from "./features/products/product.callable";
export * from "./triggers";
export * from "./schedules";
```

- **CORS:** l'app chiama `/api/**` dallo stesso dominio (rewrite di Hosting),
  quindi CORS resta disattivato. Si abilita solo per origini esplicite indicate
  nei requisiti, mai `*` sulle rotte autenticate.
- Il body grezzo (per le firme dei webhook) è in `req.rawBody`: le rotte
  webhook non devono riparsare il JSON prima della verifica della firma.

## 4. Callable o REST?

| Usa una **callable** (`onCall`) quando… | Usa la **REST** (`/api/**`) quando… |
|---|---|
| la chiama la **tua** app con l'SDK Firebase | la chiama un sistema esterno (webhook, integrazioni, export) |
| serve l'utente autenticato (arriva già verificato in `request.auth`) | servono URL stabili, metodi HTTP e codici di stato |
| vuoi App Check con `enforceAppCheck: true` | serve il body grezzo o lo streaming di file |

```ts
// src/features/products/product.callable.ts
import { onCall, HttpsError } from "firebase-functions/https";
import { CreateProductInput } from "./product.schema";
import { productService } from "./product.service";
import { requireRoleCallable } from "../../http/middleware/roles";

export const createProduct = onCall({ enforceAppCheck: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Accesso richiesto");
  requireRoleCallable(request.auth.token, ["admin", "operator"]);
  const input = CreateProductInput.safeParse(request.data);
  if (!input.success) throw new HttpsError("invalid-argument", "Dati non validi", input.error.flatten().fieldErrors);
  return productService.create(input.data, request.auth.uid);
});
```

## 5. Errori uniformi

`ApiError` e `asyncHandler` sono **identici** alla skill `nodejs-express-nosql`
(§5), e così il middleware di errore (§6), con una sola regola in più: **nessun
dettaglio interno** nella risposta e log strutturati con `logger`.

```ts
// src/utils/toHttpsError.ts — per riusare i servizi nelle callable
import { HttpsError } from "firebase-functions/https";
import { ApiError } from "./ApiError";
const CODES = { 400: "invalid-argument", 401: "unauthenticated", 403: "permission-denied", 404: "not-found", 409: "already-exists", 412: "failed-precondition", 429: "resource-exhausted" } as const;
export function toHttpsError(err: unknown): HttpsError {
  if (err instanceof HttpsError) return err;
  if (err instanceof ApiError) return new HttpsError(CODES[err.statusCode as keyof typeof CODES] ?? "internal", err.message);
  return new HttpsError("internal", "Errore interno");
}
```

I servizi lanciano `ApiError`; le rotte REST la gestiscono col middleware, le
callable la convertono con `toHttpsError`. Un solo modo di esprimere gli errori.

## 6. Autenticazione e ruoli (Firebase Auth)

```ts
// src/http/middleware/auth.ts
import { auth } from "../../config/firebase";
import { ApiError } from "../../utils/ApiError";
import { asyncHandler } from "../../utils/asyncHandler";

declare global {
  namespace Express { interface Request { user?: { uid: string; role?: string; email?: string } } }
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization ?? "";
  if (!header.startsWith("Bearer ")) throw ApiError.unauthorized("Token mancante");
  // checkRevoked = true: un utente disattivato perde subito l'accesso
  const decoded = await auth.verifyIdToken(header.slice(7), true).catch(() => {
    throw ApiError.unauthorized("Sessione non valida");
  });
  req.user = { uid: decoded.uid, role: decoded.role as string | undefined, email: decoded.email };
  next();
});

export const requireRole = (...roles: string[]) =>
  asyncHandler(async (req, _res, next) => {
    if (!req.user?.role || !roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  });
```

- I **ruoli** stanno nei **custom claims** (`auth.setCustomUserClaims(uid, { role })`),
  impostati solo da una Function riservata agli amministratori. Dopo la modifica
  il client deve rinnovare il token (`getIdToken(true)`).
- Per i ruoli **per organizzazione** (profilo `saas`) i claims non bastano: si
  verifica il documento `organizations/{orgId}/members/{uid}` (vedi `saas-gestionale`).
- **Disattivare un utente:** `auth.updateUser(uid, { disabled: true })` +
  `auth.revokeRefreshTokens(uid)`.

## 7. Firestore: repository tipizzati

```ts
// src/features/products/product.repository.ts
import { FieldValue, type FirestoreDataConverter, type Transaction } from "firebase-admin/firestore";
import { db } from "../../config/firebase";
import { Product } from "./product.schema";

const converter: FirestoreDataConverter<Product> = {
  toFirestore: (p) => p,
  fromFirestore: (snap) => Product.parse({ id: snap.id, ...snap.data() }),   // valida anche in lettura
};
const col = (orgId: string) => db.collection(`organizations/${orgId}/products`).withConverter(converter);

export const productRepository = {
  async get(orgId: string, id: string) {
    const snap = await col(orgId).doc(id).get();
    return snap.exists ? snap.data()! : null;
  },
  async list(orgId: string, opts: { limit: number; after?: string }) {
    let q = col(orgId).where("deletedAt", "==", null).orderBy("nameLower").limit(opts.limit);
    if (opts.after) {
      const cursor = await col(orgId).doc(opts.after).get();
      if (cursor.exists) q = q.startAfter(cursor);
    }
    const snap = await q.get();
    return { items: snap.docs.map((d) => d.data()), next: snap.docs.at(-1)?.id ?? null };
  },
  createInTx(tx: Transaction, orgId: string, data: Omit<Product, "id">, uid: string) {
    const ref = db.collection(`organizations/${orgId}/products`).doc();
    tx.set(ref, { ...data, createdAt: FieldValue.serverTimestamp(), createdBy: uid,
      updatedAt: FieldValue.serverTimestamp(), updatedBy: uid, deletedAt: null });
    return ref.id;
  },
};
```

Regole:
- **Solo i repository** importano `db`. Servizi e rotte parlano con i repository:
  così i servizi si testano con un repository finto.
- Transazioni (`db.runTransaction`) per ogni invariante su più documenti.
- Paginazione a cursore, `limit` sempre presente (massimo 100).
- **Mai** nomi di campo, operatori o percorsi di collezione presi dall'input
  dell'utente senza una lista di valori ammessi (es. ordinamento solo su
  `["nameLower", "createdAt"]`).
- Indici per le query composte in `firestore.indexes.json` (perimetro backend).

## 8. Limiti di uso e abuso

- **App Check** su tutte le callable (`enforceAppCheck: true`) e, per la REST,
  verifica dell'header `X-Firebase-AppCheck` nelle rotte usate dall'app.
- `express-rate-limit` in memoria **non funziona** con più istanze: per i limiti
  per utente usa un contatore su Firestore in transazione
  (`rateLimits/{uid}_{azione}` con finestra temporale) solo sulle azioni costose
  (invio email, OCR, pagamenti).
- `maxInstances` per Function come tetto di spesa.

## 9. Segreti e configurazione

```ts
import { defineSecret, defineString } from "firebase-functions/params";
export const STRIPE_SECRET = defineSecret("STRIPE_SECRET_KEY");     // valore in Secret Manager
export const APP_URL = defineString("APP_URL");                      // valore non segreto
// la Function che li usa deve dichiararli: onCall({ secrets: [STRIPE_SECRET] }, ...)
```

Mai `process.env.X` per i segreti nel codice di produzione; mai valori in `.env` committati.

**Rotazione:** ogni segreto deve poter essere cambiato senza modificare il
codice: si aggiunge una nuova versione con `firebase functions:secrets:set NOME`
e si **ripubblicano** le Function che lo usano (leggono la versione al
momento del deploy). Dopo la verifica, disabilita la versione vecchia
(`firebase functions:secrets:prune` o dalla console). Annota in `notesForHuman`
ogni segreto nuovo, con chi lo emette e come ruotarlo.

### 9.1 Richieste verso URL esterni (SSRF)

Se una Function scarica qualcosa da un URL che arriva dall'utente (anteprima
di un link, immagine da URL, webhook configurabile), un attaccante può farle
chiamare **indirizzi interni**: il server dei metadati di Google
(`169.254.169.254`, `metadata.google.internal`, che rilascia token
dell'account di servizio), `localhost`, reti private.

- Preferisci **non** scaricare URL arbitrari: chiedi all'utente di caricare il file.
- Se serve: solo `https:`, porta 443, **elenco di domini permessi** quando
  possibile; risolvi il DNS e rifiuta indirizzi privati, loopback, link-local
  (`10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `::1`, `fc00::/7`,
  `fe80::/10`); **nessun redirect automatico** (`redirect: "manual"`, e ricontrolla
  ogni destinazione); timeout breve e dimensione massima della risposta.
- Mai restituire al client il corpo grezzo di una risposta esterna.

## 10. Trigger e funzioni pianificate

- I trigger possono essere eseguiti **più di una volta** per lo stesso evento:
  rendili idempotenti (documento `processedEvents/{event.id}` creato in
  transazione, oppure scritture che portano sempre allo stesso risultato).
- Un trigger che scrive sul documento che lo ha attivato deve controllare se il
  cambiamento è già stato applicato, per evitare cicli.
- Le funzioni pianificate (`onSchedule`) lavorano a lotti con `limit` e
  riprendono da dove si erano fermate.

## 11. Log

```ts
import { logger } from "firebase-functions";
logger.info("Prodotto creato", { orgId, productId, by: uid });   // oggetti strutturati
```

Mai dati personali, token, contenuti di documenti o importi di pagamento
associati a persone nei log.

## 12. Test

- **Vitest** per i servizi con repository finti (logica pura).
- **Rotte REST:** `supertest` sull'app Express importata da `http/app.ts`,
  con l'autenticazione simulata (middleware sostituito nei test) o con
  l'emulatore di Auth.
- **Regole e repository:** con gli emulatori:
  `firebase emulators:exec --only firestore,auth "npm test"`.
- Script nel `package.json`: `"test": "vitest run"`, `"lint": "eslint src"`,
  `"build": "tsc -p tsconfig.json"`. Il revisore li esegue tutti.

## 13. Deploy

Lo esegue **solo la fase di rilascio** (skill `firebase-release`), con
`firebase.json` dell'umano (`functions.source = "app/backend"`, runtime Node 22).
Il backend non contiene Dockerfile né configurazioni di altre piattaforme.
