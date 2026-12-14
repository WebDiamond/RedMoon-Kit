---
name: nodejs-express-nosql
description: >
  Use this skill whenever the user wants to build, structure, or improve a
  backend monolith with Node.js and Express.js on a NoSQL database.
  Triggers include: "Node.js backend", "Express server", "Express API",
  "Express REST", "Express middleware", "Express router", "MongoDB",
  "Mongoose", "Firestore backend", "Firebase Admin SDK", "Redis Node",
  "NoSQL backend", "REST API Node", "JWT authentication backend", "bcrypt",
  "helmet", "cors express", "rate limiting", "multer", "nodemon", "ts-node",
  "Node monolith", "Node.js CRUD", "MVC Node", "repository pattern Node".
  Also triggers for: structuring a Node.js project, error handling middleware,
  Zod/Joi validation, connecting to MongoDB Atlas, deploying Node apps to
  Railway, Render, or Docker. Always use for Node.js + Express + NoSQL —
  even for a single component (e.g. "set up MongoDB with Node"), to ensure
  solid production-ready architecture.
---

# Node.js + Express + NoSQL Backend Skill

Guida completa per costruire **backend monolitici** con **Node.js**,
**Express.js** e database **NoSQL** (MongoDB/Mongoose come riferimento
principale, con note per Firebase Admin e Redis).

---

## 1. Scaffolding e struttura progetto

### Init progetto TypeScript
```bash
mkdir my-api && cd my-api
npm init -y
npm install express mongoose dotenv cors helmet morgan bcryptjs jsonwebtoken zod
npm install -D typescript ts-node-dev @types/node @types/express @types/bcryptjs @types/jsonwebtoken @types/cors @types/morgan
npx tsc --init
```

### `tsconfig.json` (base consigliata)
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "rootDir": "src",
    "outDir": "dist",
    "strict": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "baseUrl": ".",
    "paths": { "@/*": ["src/*"] }
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

### `package.json` — script utili
```json
{
  "scripts": {
    "dev": "ts-node-dev --respawn --transpile-only src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "lint": "eslint src/"
  }
}
```

### Struttura directory (pattern feature-based)
```
src/
├── config/               # Config DB, env, costanti
│   ├── db.ts
│   └── env.ts
├── features/             # Moduli per dominio
│   ├── auth/
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.routes.ts
│   │   └── auth.schema.ts     # Zod validation
│   ├── users/
│   │   ├── user.controller.ts
│   │   ├── user.service.ts
│   │   ├── user.routes.ts
│   │   ├── user.model.ts      # Mongoose model
│   │   └── user.types.ts
│   └── posts/
├── middleware/
│   ├── auth.middleware.ts     # JWT guard
│   ├── error.middleware.ts    # Global error handler
│   ├── validate.middleware.ts # Zod body validation
│   └── upload.middleware.ts   # Multer
├── utils/
│   ├── ApiError.ts
│   ├── asyncHandler.ts
│   └── logger.ts
├── app.ts                # Express app (senza listen)
└── index.ts              # Entry point (listen)
```

---

## 2. Entry point e App

```ts
// src/index.ts
import "dotenv/config";
import { app } from "./app";
import { connectDB } from "./config/db";

const PORT = process.env.PORT ?? 3000;

async function main() {
  await connectDB();
  app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
}

main().catch(console.error);
```

```ts
// src/app.ts
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { errorMiddleware } from "./middleware/error.middleware";
import { authRoutes } from "./features/auth/auth.routes";
import { userRoutes } from "./features/users/user.routes";
import { postRoutes } from "./features/posts/post.routes";

export const app = express();

// Middleware globali
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? "*" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// Routes
app.use("/api/auth",  authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);

// Health check
app.get("/health", (_req, res) => res.json({ status: "ok", uptime: process.uptime() }));

// Global error handler (DEVE essere l'ultimo middleware)
app.use(errorMiddleware);
```

---

## 3. Connessione MongoDB con Mongoose

```ts
// src/config/db.ts
import mongoose from "mongoose";

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI non definita");

  mongoose.connection.on("connected", () => console.log("✅ MongoDB connesso"));
  mongoose.connection.on("error",     (err) => console.error("❌ MongoDB errore:", err));
  mongoose.connection.on("disconnected", () => console.warn("⚠️ MongoDB disconnesso"));

  await mongoose.connect(uri, {
    dbName: process.env.DB_NAME ?? "mydb",
  });
}
```

### `.env`
```
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/
DB_NAME=myapp
JWT_SECRET=supersecretkey_change_in_production
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
```

---

## 4. Modelli Mongoose

```ts
// src/features/users/user.model.ts
import { Schema, model, Types, Document } from "mongoose";
import bcrypt from "bcryptjs";

export interface IUser extends Document {
  _id: Types.ObjectId;
  displayName: string;
  email: string;
  password: string;
  role: "user" | "admin";
  avatarUrl?: string;
  createdAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

const userSchema = new Schema<IUser>(
  {
    displayName: { type: String, required: true, trim: true },
    email:       { type: String, required: true, unique: true, lowercase: true },
    password:    { type: String, required: true, select: false }, // non incluso di default
    role:        { type: String, enum: ["user", "admin"], default: "user" },
    avatarUrl:   { type: String },
  },
  { timestamps: true }
);

// Hash password prima del salvataggio
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Metodo di istanza per confronto password
userSchema.methods.comparePassword = function (candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

// Rimuovi __v e _id raw dalla serializzazione JSON
userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    delete ret.password;
    return ret;
  },
});

export const User = model<IUser>("User", userSchema);
```

---

## 5. Utility: ApiError e asyncHandler

```ts
// src/utils/ApiError.ts
export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }

  static badRequest(msg: string)    { return new ApiError(400, msg); }
  static unauthorized(msg = "Non autorizzato") { return new ApiError(401, msg); }
  static forbidden(msg = "Accesso negato")     { return new ApiError(403, msg); }
  static notFound(msg = "Risorsa non trovata") { return new ApiError(404, msg); }
  static internal(msg = "Errore interno")      { return new ApiError(500, msg); }
}
```

```ts
// src/utils/asyncHandler.ts
import { Request, Response, NextFunction, RequestHandler } from "express";

// Wrapper per eliminare i try/catch ripetuti nei controller
export const asyncHandler =
  (fn: RequestHandler) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);
```

---

## 6. Middleware

### Global Error Handler
```ts
// src/middleware/error.middleware.ts
import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";
import { ZodError } from "zod";

export function errorMiddleware(
  err: unknown, _req: Request, res: Response, _next: NextFunction
) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false, message: err.message, details: err.details,
    });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false, message: "Dati non validi", errors: err.flatten().fieldErrors,
    });
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, message: "Errore interno del server" });
}
```

### Validazione con Zod
```ts
// src/middleware/validate.middleware.ts
import { AnyZodObject } from "zod";
import { Request, Response, NextFunction } from "express";

export const validate = (schema: AnyZodObject) =>
  (req: Request, _res: Response, next: NextFunction) => {
    schema.parse({ body: req.body, query: req.query, params: req.params });
    next();
  };
```

### JWT Auth Guard
```ts
// src/middleware/auth.middleware.ts
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { ApiError } from "../utils/ApiError";
import { User } from "../features/users/user.model";

declare global {
  namespace Express { interface Request { user?: IUser } }
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) throw ApiError.unauthorized("Token mancante");

  const payload = jwt.verify(token, process.env.JWT_SECRET!) as { id: string };
  const user = await User.findById(payload.id);
  if (!user) throw ApiError.unauthorized("Utente non trovato");

  req.user = user;
  next();
});

export const requireRole = (...roles: string[]) =>
  asyncHandler(async (req, _res, next) => {
    if (!roles.includes(req.user!.role)) throw ApiError.forbidden();
    next();
  });
```

---

## 7. Feature completa: Auth

### Schema Zod
```ts
// src/features/auth/auth.schema.ts
import { z } from "zod";

export const registerSchema = z.object({
  body: z.object({
    displayName: z.string().min(2),
    email:       z.string().email(),
    password:    z.string().min(8),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email:    z.string().email(),
    password: z.string().min(1),
  }),
});
```

### Service
```ts
// src/features/auth/auth.service.ts
import jwt from "jsonwebtoken";
import { User } from "../users/user.model";
import { ApiError } from "../../utils/ApiError";

function signToken(id: string) {
  return jwt.sign({ id }, process.env.JWT_SECRET!, {
    expiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  });
}

export async function register(displayName: string, email: string, password: string) {
  const exists = await User.findOne({ email });
  if (exists) throw ApiError.badRequest("Email già registrata");
  const user = await User.create({ displayName, email, password });
  return { user, token: signToken(String(user._id)) };
}

export async function login(email: string, password: string) {
  const user = await User.findOne({ email }).select("+password");
  if (!user || !(await user.comparePassword(password)))
    throw ApiError.unauthorized("Credenziali non valide");
  return { user, token: signToken(String(user._id)) };
}
```

### Controller
```ts
// src/features/auth/auth.controller.ts
import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import * as AuthService from "./auth.service";

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { displayName, email, password } = req.body;
  const { user, token } = await AuthService.register(displayName, email, password);
  res.status(201).json({ success: true, user, token });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const { user, token } = await AuthService.login(email, password);
  res.json({ success: true, user, token });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, user: req.user });
});
```

### Routes
```ts
// src/features/auth/auth.routes.ts
import { Router } from "express";
import { validate } from "../../middleware/validate.middleware";
import { requireAuth } from "../../middleware/auth.middleware";
import { registerSchema, loginSchema } from "./auth.schema";
import * as AuthController from "./auth.controller";

export const authRoutes = Router();

authRoutes.post("/register", validate(registerSchema), AuthController.register);
authRoutes.post("/login",    validate(loginSchema),    AuthController.login);
authRoutes.get("/me",        requireAuth,              AuthController.getMe);
```

---

## 8. CRUD generico con Mongoose

```ts
// src/features/posts/post.service.ts
import { Post } from "./post.model";
import { ApiError } from "../../utils/ApiError";

export async function getPosts(page = 1, limit = 10, authorId?: string) {
  const filter = authorId ? { authorId } : {};
  const [docs, total] = await Promise.all([
    Post.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Post.countDocuments(filter),
  ]);
  return { docs, total, page, pages: Math.ceil(total / limit) };
}

export async function getPostById(id: string) {
  const post = await Post.findById(id).lean();
  if (!post) throw ApiError.notFound("Post non trovato");
  return post;
}

export async function createPost(data: CreatePostDto, authorId: string) {
  return Post.create({ ...data, authorId });
}

export async function updatePost(id: string, data: Partial<CreatePostDto>, userId: string) {
  const post = await Post.findById(id);
  if (!post) throw ApiError.notFound("Post non trovato");
  if (String(post.authorId) !== userId) throw ApiError.forbidden();
  Object.assign(post, data);
  return post.save();
}

export async function deletePost(id: string, userId: string) {
  const post = await Post.findById(id);
  if (!post) throw ApiError.notFound("Post non trovato");
  if (String(post.authorId) !== userId) throw ApiError.forbidden();
  await post.deleteOne();
}
```

---

## 9. Upload file con Multer

```ts
// src/middleware/upload.middleware.ts
import multer from "multer";
import path from "path";
import { ApiError } from "../utils/ApiError";

const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (_req, file, cb) =>
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`),
});

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(ApiError.badRequest("Formato file non supportato") as unknown as null, false);
  },
});

// Uso in route
// router.post("/avatar", requireAuth, upload.single("avatar"), uploadController);
```

---

## 10. Rate Limiting e Sicurezza

```bash
npm install express-rate-limit
```

```ts
import rateLimit from "express-rate-limit";

// Limite globale
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));

// Limite più stretto per auth
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: "Troppi tentativi" });
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
```

---

## 11. Redis per cache / sessioni (opzionale)

```bash
npm install ioredis
```

```ts
// src/config/redis.ts
import Redis from "ioredis";
export const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

// Cache helper
export async function withCache<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  const data = await fn();
  await redis.setex(key, ttl, JSON.stringify(data));
  return data;
}

// Uso in service
const posts = await withCache("posts:page:1", 60, () => getPosts(1));
```

---

## 12. Deploy

### Dockerfile (produzione)
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

### Piattaforme consigliate
| Piattaforma | Note |
|---|---|
| **Railway** | Deploy da GitHub, variabili env, MongoDB add-on |
| **Render** | Free tier, Web Service + Managed DB |
| **Fly.io** | Container-based, ottimo per bassa latenza EU |
| **Docker + VPS** | Massimo controllo (DigitalOcean, Hetzner, OVH) |

---

## 13. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| `MongooseServerSelectionError` | IP non in whitelist MongoDB Atlas |
| JWT `invalid signature` | `JWT_SECRET` diverso tra firma e verifica |
| CORS error dal browser | Controlla `CLIENT_ORIGIN` e `cors()` config |
| `Cannot set headers after sent` | Usa `return next(err)` nei controller, non `next(err)` senza return |
| Memory leak con Mongoose | Usa `.lean()` per query read-only, chiudi connessione correttamente |
| Upload file non trovato | Aggiungi `app.use("/uploads", express.static("uploads"))` |

---

## Riferimenti
- Express.js: https://expressjs.com
- Mongoose: https://mongoosejs.com/docs
- Zod: https://zod.dev
- JWT (jsonwebtoken): https://github.com/auth0/node-jsonwebtoken
- MongoDB Atlas: https://www.mongodb.com/atlas
- ioredis: https://github.com/redis/ioredis
