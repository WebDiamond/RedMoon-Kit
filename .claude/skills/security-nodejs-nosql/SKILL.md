---
name: security-nodejs-nosql
description: >
  Use this skill whenever the user asks about security, hardening, or
  vulnerabilities in a Node.js and Express backend with NoSQL databases.
  Triggers include: "Node.js security", "Express security", "API security
  Node", "NoSQL injection", "MongoDB injection", "Mongoose security",
  "JWT security Node", "bcrypt Node", "helmet Express", "rate limiting
  Express", "CORS security Express", "input validation security Node",
  "Zod security", "sanitize MongoDB query", "Express CSRF", "secure
  headers Node", "Express brute force", "Node secrets management",
  "environment variables Node security", "SQL injection NoSQL",
  "prototype pollution Node", "Express error handling security",
  "secure file upload Node", "multer security", "OWASP Node.js".
  Always use alongside nodejs-express-nosql when security topics arise —
  even for basic questions like "how do I hash passwords in Node".
---

# Security Best Practices — Node.js + Express + NoSQL

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> il backend è su **Cloud Functions + Firestore + Firebase Auth** (skill
> `firebase-functions-backend`). Segui anche `git-workflow`; in caso di
> conflitto valgono `docs/requisiti.md`, poi la skill del profilo, poi questa.

## 0. Adattamento a Firebase (leggere prima del resto)

| Sezione di questa skill | Nel kit |
|---|---|
| §1–2 Dipendenze e setup Express (helmet, cors, body limit) | **Valide** per l'app Express nella Function `api`. CORS disattivato (stessa origine tramite Hosting) salvo origini esplicite nei requisiti. |
| §3 NoSQL injection (MongoDB) | **Adattata:** Firestore non interpreta operatori dall'input come MongoDB, ma resta vietato usare nomi di campo, operatori, percorsi di collezione o direzioni di ordinamento presi dall'utente senza una lista di valori ammessi. Valida sempre gli id dei documenti (niente `/`). |
| §4 Password con bcrypt | **Non si usa:** le password le gestisce Firebase Auth. Mai salvare password o loro hash in Firestore. |
| §5 JWT e refresh token | **Sostituita:** verifica dell'ID token con `auth.verifyIdToken(token, true)` (controllo di revoca attivo); ruoli nei custom claims; disattivazione con `updateUser({ disabled: true })` + `revokeRefreshTokens`. Niente JWT firmati in proprio. |
| §6 Validazione con Zod | **Valida e obbligatoria**, sia nelle rotte REST sia nelle callable (`request.data` non è affidabile). |
| §7 Upload file | **Sostituita:** upload diretto su Firebase Storage con regole su proprietario, `contentType` e `size`; elaborazione nei trigger `onObjectFinalized`; rimozione dei metadati dalle immagini. |
| §8 Rate limiting | **Sostituita:** App Check (`enforceAppCheck: true`) + contatori per utente su Firestore in transazione per le azioni costose; `maxInstances` come tetto. Il rate limit in memoria non funziona con più istanze. |
| §9 Variabili d'ambiente e segreti | **Sostituita:** `defineSecret` (Secret Manager) e `defineString`; nessun valore nel repository. |
| §10 Error handling | **Valida:** nessuno stack trace o dettaglio interno verso il client; `HttpsError` con messaggi in italiano nelle callable. |
| §11 Checklist | **Valida**, con le sostituzioni di questa tabella. |

In aggiunta, specifici di Firebase:
- **Regole di sicurezza:** Firestore e Storage negano tutto per default; il
  client scrive solo ciò che le regole consentono esplicitamente; le operazioni
  sensibili passano dalle Function. Ogni modifica alle regole ha i suoi test.
- **Admin SDK = accesso totale:** le Function ignorano le regole, quindi ogni
  Function deve fare **lei** i controlli di autenticazione, ruolo e appartenenza.
- **Trigger idempotenti:** gli eventi possono arrivare più volte.


Guida alla sicurezza per backend Node.js/Express con MongoDB/NoSQL:
iniezione, autenticazione, autorizzazione, validazione, header, secrets.

> **Principio guida:** _"Valida tutto ciò che entra, cifra tutto ciò
> che è sensibile, logga tutto ciò che è sospetto."_
> Il backend è l'unico confine di sicurezza reale — il client non
> è mai attendibile.

---

## 1. Dipendenze di sicurezza fondamentali

```bash
npm install helmet express-rate-limit cors express-mongo-sanitize
npm install hpp express-validator zod
npm install jsonwebtoken bcryptjs
npm install -D @types/bcryptjs @types/jsonwebtoken
```

| Pacchetto | Scopo |
|---|---|
| `helmet` | Security headers HTTP |
| `express-rate-limit` | Rate limiting per prevenire brute force |
| `express-mongo-sanitize` | Previene NoSQL injection |
| `hpp` | Previene HTTP Parameter Pollution |
| `zod` | Validazione e sanitizzazione input tipizzata |
| `bcryptjs` | Hash password sicuro |
| `jsonwebtoken` | JWT con opzioni sicure |

---

## 2. Setup sicuro dell'app Express

```ts
// src/app.ts
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import mongoSanitize from "express-mongo-sanitize";
import cors from "cors";
import hpp from "hpp";

const app = express();

// ── 1. Helmet — security headers ──────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'"],
      styleSrc:   ["'self'"],
      imgSrc:     ["'self'", "data:", "https:"],
    },
  },
  crossOriginEmbedderPolicy: false, // aggiusta se usi immagini esterne
}));

// ── 2. CORS — origini permesse ──────────────────────────────────────
const allowedOrigins = (process.env.CLIENT_ORIGINS ?? "").split(",");
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) callback(null, true);
    else callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
}));

// ── 3. Body parsing con limite ─────────────────────────────────────
app.use(express.json({ limit: "10kb" }));  // blocca payload enormi
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// ── 4. NoSQL Injection sanitization ───────────────────────────────
// Rimuove $ e . dai body/query per prevenire MongoDB operator injection
app.use(mongoSanitize());

// ── 5. HTTP Parameter Pollution ────────────────────────────────────
app.use(hpp());

// ── 6. Rate limiting globale ───────────────────────────────────────
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minuti
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Troppe richieste, riprova tra poco" },
}));
```

---

## 3. NoSQL Injection — prevenzione

MongoDB è vulnerabile all'injection tramite operatori come `$where`,
`$gt`, `$ne` inseriti nel body JSON.

```ts
// ❌ VULNERABILE — query diretta con input utente
const user = await User.findOne({ email: req.body.email });
// Se body = { "email": { "$ne": null } } → restituisce il primo utente!

// ✅ SOLUZIONE 1: express-mongo-sanitize (rimuove $)
// (già configurato in app.ts — copre il caso base)

// ✅ SOLUZIONE 2: validazione con Zod — tipo stringa garantito
const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
const { email, password } = schema.parse(req.body);
// email è garantita essere una stringa, non un oggetto

// ✅ SOLUZIONE 3: Mongoose cast automatico
// Mongoose tenta di fare il cast dei tipi — una stringa non verrà
// castata ad operatore MongoDB, quindi è naturalmente più sicuro
const user = await User.findOne({ email: String(email) });

// ❌ PERICOLOSO — $where con funzioni JavaScript
User.find({ $where: `this.email === '${userInput}'` }); // MAI
// Disabilita a livello Mongoose:
mongoose.set("allowDiskUse", false);
```

---

## 4. Password — hashing sicuro con bcrypt

```ts
import bcrypt from "bcryptjs";

// ✅ Hash password — cost factor 12 (buon compromesso sicurezza/velocità)
// Non usare < 10 in produzione; non usare > 14 (troppo lento)
const SALT_ROUNDS = 12;

async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// ✅ Nel Mongoose model — hash nel pre-save hook (vedi nodejs-express-nosql skill)
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
  next();
});

// ❌ NON fare:
// MD5, SHA1, SHA256 per password — non sono lenti by design
// bcrypt.hashSync in async context — blocca l'event loop
```

---

## 5. JWT — configurazione sicura

```ts
import jwt from "jsonwebtoken";
import { z } from "zod";

const JWT_SECRET = process.env.JWT_SECRET!;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET deve essere almeno 32 caratteri");
}

// ✅ Firma con opzioni sicure
function signToken(userId: string, role: string): string {
  return jwt.sign(
    { sub: userId, role },  // payload minimo — no dati sensibili
    JWT_SECRET,
    {
      expiresIn: "15m",     // access token breve (15 min)
      issuer: "myapp.com",
      audience: "myapp-api",
      algorithm: "HS256",
    }
  );
}

// ✅ Verifica con tutti i campi
const JwtPayloadSchema = z.object({
  sub: z.string(),
  role: z.enum(["user", "admin"]),
  iss: z.literal("myapp.com"),
  aud: z.string(),
});

function verifyToken(token: string) {
  const decoded = jwt.verify(token, JWT_SECRET, {
    issuer: "myapp.com",
    audience: "myapp-api",
    algorithms: ["HS256"],
  });
  return JwtPayloadSchema.parse(decoded);
}

// ❌ Evitare:
// jwt.sign({ ...user }) — non mettere l'intero oggetto utente nel payload
// expiresIn: "30d"     — access token troppo lunghi
// algorithm: "none"    — mai accettare algoritmo none
// jwt.verify(token, "")  — secret vuoto
```

### Refresh Token con rotazione
```ts
// Refresh token — long-lived, memorizzato in DB, un solo uso
async function issueRefreshToken(userId: string): Promise<string> {
  const token = crypto.randomBytes(64).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 giorni

  // Salva hash del token (non in chiaro)
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  await RefreshToken.create({ userId, hash, expiresAt });

  return token;
}

async function rotateRefreshToken(rawToken: string) {
  const hash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const stored = await RefreshToken.findOne({ hash, used: false });
  if (!stored || stored.expiresAt < new Date()) throw ApiError.unauthorized();

  // Invalida il vecchio token (rotazione)
  await stored.updateOne({ used: true });

  // Emetti nuovi token
  const newAccess  = signToken(stored.userId, stored.role);
  const newRefresh = await issueRefreshToken(stored.userId);
  return { accessToken: newAccess, refreshToken: newRefresh };
}
```

---

## 6. Validazione input con Zod — defense in depth

```ts
import { z } from "zod";

// ✅ Schema rigorosi — rifiuta tutto ciò che non conosci
const createPostSchema = z.object({
  body: z.object({
    title: z.string()
      .min(3, "Titolo troppo corto")
      .max(200, "Titolo troppo lungo")
      .trim()
      .transform(s => s.replace(/<[^>]*>/g, "")),  // strip HTML
    content: z.string().min(1).max(50_000),
    tags: z.array(z.string().max(30)).max(10).optional(),
    url: z.string().url()
      .refine(u => ["https:"].includes(new URL(u).protocol), "Solo HTTPS")
      .optional(),
  }),
});

// ✅ Sanitizzazione file path — previeni path traversal
function safePath(userInput: string): string {
  const safe = path.basename(userInput); // rimuove ../../../
  if (safe !== userInput) throw ApiError.badRequest("Path non valido");
  return safe;
}

// ✅ Previeni Prototype Pollution
app.use((req, _res, next) => {
  // Rimuovi chiavi pericolose dall'input
  const dangerous = ["__proto__", "constructor", "prototype"];
  function sanitize(obj: Record<string, unknown>): void {
    for (const key of dangerous) {
      if (key in obj) delete obj[key];
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === "object") sanitize(val as Record<string, unknown>);
    }
  }
  if (req.body) sanitize(req.body);
  next();
});
```

---

## 7. Upload file sicuro

```ts
import multer from "multer";
import path from "path";
import crypto from "crypto";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export const upload = multer({
  storage: multer.diskStorage({
    destination: "/var/uploads",
    filename: (_req, _file, cb) => {
      // ✅ Nome file random — previeni sovrascrittura e path traversal
      const name = `${Date.now()}-${crypto.randomBytes(16).toString("hex")}`;
      cb(null, name); // no estensione dal client
    },
  }),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 10,
  },
  fileFilter: (_req, file, cb) => {
    // ✅ Controlla MIME type — non l'estensione del nome file
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(ApiError.badRequest("Tipo file non ammesso") as never);
    }
    cb(null, true);
  },
});

// ✅ Dopo l'upload — verifica magic bytes (non fidarti solo del MIME)
import { fileTypeFromFile } from "file-type";

async function verifyFileType(filePath: string): Promise<void> {
  const type = await fileTypeFromFile(filePath);
  if (!type || !ALLOWED_MIME.has(type.mime)) {
    fs.unlinkSync(filePath); // elimina il file sospetto
    throw ApiError.badRequest("Contenuto file non valido");
  }
}
```

---

## 8. Rate Limiting per rotte sensibili

```ts
import rateLimit from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redis } from "../config/redis";

// ✅ Rate limit strict per auth (brute force)
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  store: new RedisStore({ sendCommand: (...args) => redis.call(...args) }),
  skipSuccessfulRequests: true, // conta solo tentativi falliti
  message: { error: "Troppi tentativi, riprova tra 15 minuti" },
});

// ✅ Rate limit per password reset (previeni email spam)
export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 ora
  max: 3,
  message: { error: "Massimo 3 reset password per ora" },
});

// Applica nelle route
router.post("/login",    authLimiter,          AuthController.login);
router.post("/register", authLimiter,          AuthController.register);
router.post("/forgot",   passwordResetLimiter, AuthController.forgotPassword);
```

---

## 9. Variabili d'ambiente e secrets

```ts
// src/config/env.ts — validazione all'avvio
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV:     z.enum(["development", "test", "production"]),
  PORT:         z.coerce.number().default(3000),
  MONGODB_URI:  z.string().url(),
  JWT_SECRET:   z.string().min(32, "JWT_SECRET troppo corto (min 32 char)"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  CLIENT_ORIGINS: z.string(),
  REDIS_URL:    z.string().url().optional(),
});

// Valida all'avvio — l'app non parte se manca qualcosa
export const env = EnvSchema.parse(process.env);

// ❌ NON versionare mai .env con valori reali
// .gitignore deve contenere: .env .env.production .env.local
```

---

## 10. Error handling sicuro — no leak di stack trace

```ts
// ✅ Global error handler — non esporre mai lo stack in produzione
export function errorMiddleware(
  err: unknown, _req: Request, res: Response, _next: NextFunction
) {
  const isProd = process.env.NODE_ENV === "production";

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      // details solo in sviluppo
      ...(isProd ? {} : { details: err.details }),
    });
  }

  // Errori inaspettati — log completo server-side, risposta generica al client
  console.error("Unhandled error:", err);

  res.status(500).json({
    success: false,
    message: isProd ? "Errore interno del server" : String(err),
  });
}
```

---

## 11. Checklist sicurezza — Node.js + Express + NoSQL

```
✅ helmet() configurato (CSP, HSTS, X-Frame)
✅ CORS: origini esplicite, no wildcard in produzione
✅ Body limit: express.json({ limit: "10kb" })
✅ express-mongo-sanitize per NoSQL injection
✅ hpp() per HTTP Parameter Pollution
✅ Rate limiting globale + strict su rotte auth
✅ Zod validation su tutti gli input (body, params, query)
✅ Prototype Pollution protection
✅ bcrypt con cost factor ≥ 12
✅ JWT: secret > 32 char, expiry breve (15m), no dati sensibili
✅ Refresh token con rotazione e hash SHA-256 in DB
✅ File upload: MIME check + magic bytes + nome random
✅ Path traversal prevention (path.basename)
✅ Error handler: stack trace nascosto in produzione
✅ Validazione .env all'avvio con Zod
✅ .env non versionato (.gitignore)
✅ npm audit clean (no HIGH/CRITICAL)
✅ MongoDB: $where disabilitato, query tipizzate con Mongoose
```

---

## Riferimenti
- OWASP Node.js Security Cheatsheet: https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html
- Express Security Best Practices: https://expressjs.com/en/advanced/best-practice-security.html
- Helmet.js: https://helmetjs.github.io
- express-mongo-sanitize: https://github.com/fiznool/express-mongo-sanitize
- OWASP Top 10: https://owasp.org/www-project-top-ten
- JWT Best Practices: https://datatracker.ietf.org/doc/html/rfc8725
