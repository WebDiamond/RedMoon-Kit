---
name: firebase-deploy
description: >
  Use this skill whenever the user wants to deploy, host, or publish an
  application using Firebase services. Triggers include: "Firebase Hosting",
  "firebase deploy", "firebase init", "firebase-tools", "deploy to Firebase",
  "Firebase CLI", "Firebase preview channel", "Firebase custom domain",
  "Firebase Hosting + Functions", "deploy React to Firebase", "deploy Vite
  to Firebase", "deploy Next.js Firebase", "Firebase App Hosting", "Firebase
  Rewrite rules", "firebase.json", "hosting channel", "firebase target",
  "multi-site Firebase", "Firebase CI/CD", "GitHub Actions Firebase deploy".
  Also triggers for: deploying Cloud Functions alongside Hosting, setting up
  Firebase App Hosting (new managed hosting for frameworks), configuring
  custom domains and SSL on Firebase, or any request to go live with an
  app using Firebase infrastructure. Always use this skill even if the user
  mentions "just deploying" without specifying Firebase — when Firebase is
  the chosen platform, this skill ensures correct config and zero downtime.
---

# Firebase Deploy Skill

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> - segui anche `git-workflow` (perimetro, branch, commit);
> - in caso di conflitto valgono, in ordine: `docs/requisiti.md` del progetto,
>   il profilo di stack (`stacks/<profilo>.md`), le skill di dominio
>   (`saas-gestionale`, `custom-app`, `phaser-game`…), poi questa skill;
> - il deploy lo esegue **solo la fase di rilascio**, secondo `firebase-release`;
>   `firebase.json` appartiene all'umano e gli agenti non lo modificano;
> - niente preview channel, App Hosting o domini personalizzati se non richiesti
>   dai requisiti: si pubblicano solo i target cambiati (hosting, functions, firestore).

Guida completa per pubblicare applicazioni web (SPA, SSR, API) su
**Firebase Hosting**, **Cloud Functions** e **Firebase App Hosting**
(il nuovo hosting managed per framework come Next.js).

---

## 1. Prerequisiti e installazione Firebase CLI

```bash
npm install -g firebase-tools
firebase --version    # verifica installazione

# Login con account Google
firebase login

# Login non interattivo (CI/CD)
firebase login:ci     # genera un token da usare come FIREBASE_TOKEN
```

---

## 2. Firebase Hosting — SPA (React, Vite, Vue…)

### Init progetto
```bash
cd my-app
firebase init hosting
```
Risposte consigliate al wizard:
- **Project**: seleziona o crea il progetto Firebase
- **Public directory**: `dist` (Vite) oppure `build` (CRA)
- **Single-page app (rewrite all to index.html)**: **Yes**
- **Automatic GitHub Actions deploy**: opzionale (vedi sezione CI/CD)

### `firebase.json` — configurazione completa per SPA
```json
{
  "hosting": {
    "public": "dist",
    "ignore": [
      "firebase.json",
      "**/.*",
      "**/node_modules/**"
    ],
    "rewrites": [
      { "source": "**", "destination": "/index.html" }
    ],
    "headers": [
      {
        "source": "**/*.@(js|css|woff2)",
        "headers": [
          { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
        ]
      },
      {
        "source": "**/*.html",
        "headers": [
          { "key": "Cache-Control", "value": "no-cache" }
        ]
      },
      {
        "source": "**",
        "headers": [
          { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
          { "key": "X-Content-Type-Options", "value": "nosniff" }
        ]
      }
    ]
  }
}
```

### Build e deploy
```bash
# Build produzione
npm run build

# Deploy hosting
firebase deploy --only hosting

# Deploy con messaggio (visibile nella console Firebase)
firebase deploy --only hosting -m "Release v1.2.0"
```

---

## 3. Preview Channels (staging / feature branch)

I preview channel permettono di pubblicare versioni temporanee dell'app
su URL univoci, senza toccare la produzione.

```bash
# Crea/aggiorna un canale di staging
firebase hosting:channel:deploy staging

# Canale con scadenza automatica (7 giorni)
firebase hosting:channel:deploy feature-login --expires 7d

# Lista canali attivi
firebase hosting:channel:list

# Elimina un canale
firebase hosting:channel:delete staging
```

L'URL del canale ha la forma:
`https://my-app--staging-HASH.web.app`

---

## 4. Hosting + Cloud Functions (SSR / API)

### `firebase.json` con rewrite verso Functions
```json
{
  "hosting": {
    "public": "public",
    "rewrites": [
      {
        "source": "/api/**",
        "function": "api"
      },
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  },
  "functions": {
    "source": "functions",
    "runtime": "nodejs20"
  }
}
```

### Struttura progetto con Functions
```
project/
├── public/           # Frontend buildato
├── functions/
│   ├── src/
│   │   └── index.ts  # Entry point functions
│   ├── package.json
│   └── tsconfig.json
└── firebase.json
```

```ts
// functions/src/index.ts
import { onRequest } from "firebase-functions/v2/https";
import express from "express";

const app = express();
app.get("/api/hello", (_req, res) => res.json({ message: "Hello from Firebase!" }));

export const api = onRequest(app);
```

```bash
# Deploy hosting + functions insieme
firebase deploy --only hosting,functions

# Solo functions
firebase deploy --only functions

# Solo una function specifica
firebase deploy --only functions:api
```

---

## 5. Firebase App Hosting (Next.js / Angular / framework SSR)

Firebase App Hosting è il servizio managed per framework moderni con SSR.
Gestisce build, deploy e scaling automaticamente da GitHub.

### Setup via Console
1. Vai su Firebase Console → **App Hosting** → "Get started"
2. Connetti il repository GitHub
3. Scegli il branch di produzione (es. `main`)
4. Firebase rileva automaticamente il framework (Next.js, Angular, ecc.)

### `apphosting.yaml` — configurazione opzionale
```yaml
runConfig:
  cpu: 1
  memoryMiB: 512
  concurrency: 80
  minInstances: 0
  maxInstances: 10

env:
  - variable: NEXT_PUBLIC_API_URL
    value: https://api.myapp.com
  - variable: DATABASE_URL
    secret: database-url   # riferimento a Secret Manager
```

### Variabili d'ambiente sicure (Secret Manager)
```bash
# Crea un segreto
firebase apphosting:secrets:set DATABASE_URL

# Concedi accesso al service account App Hosting
firebase apphosting:secrets:grantaccess DATABASE_URL
```

---

## 6. Custom Domain e SSL

```bash
# Via Firebase Console: Hosting → Add custom domain
# Oppure via CLI:
firebase hosting:sites:list

# 1. Aggiungi dominio nella console Firebase
# 2. Aggiungi record DNS (A o CNAME) nel tuo provider
# 3. Firebase provisiona SSL automaticamente (Let's Encrypt)
```

**Record DNS da configurare:**
| Tipo | Nome | Valore |
|---|---|---|
| A | `@` | `151.101.1.195` |
| A | `@` | `151.101.65.195` |
| CNAME | `www` | `my-app.web.app` |

---

## 7. Multi-site (più app sullo stesso progetto)

```bash
# Crea un secondo sito
firebase hosting:sites:create my-admin-panel

# Configura target nel .firebaserc
firebase target:apply hosting main-app my-main-app
firebase target:apply hosting admin my-admin-panel
```

```json
// firebase.json — multi-target
{
  "hosting": [
    {
      "target": "main-app",
      "public": "apps/main/dist",
      "rewrites": [{ "source": "**", "destination": "/index.html" }]
    },
    {
      "target": "admin",
      "public": "apps/admin/dist",
      "rewrites": [{ "source": "**", "destination": "/index.html" }]
    }
  ]
}
```

```bash
firebase deploy --only hosting:main-app
firebase deploy --only hosting:admin
```

---

## 8. CI/CD con GitHub Actions

```yaml
# .github/workflows/firebase-deploy.yml
name: Deploy to Firebase Hosting

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: npm run build
        env:
          VITE_FIREBASE_API_KEY: ${{ secrets.VITE_FIREBASE_API_KEY }}
          VITE_FIREBASE_PROJECT_ID: ${{ secrets.VITE_FIREBASE_PROJECT_ID }}

      # Deploy produzione su push a main
      - name: Deploy to Firebase Hosting (Production)
        if: github.ref == 'refs/heads/main'
        uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: ${{ secrets.GITHUB_TOKEN }}
          firebaseServiceAccount: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
          channelId: live
          projectId: my-firebase-project

      # Deploy preview su Pull Request
      - name: Deploy to Firebase Hosting (Preview)
        if: github.event_name == 'pull_request'
        uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: ${{ secrets.GITHUB_TOKEN }}
          firebaseServiceAccount: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
          projectId: my-firebase-project
```

### Generare il Service Account per CI
```bash
# Via CLI
firebase init hosting:github

# Oppure manualmente: Console Firebase → Impostazioni progetto
# → Account di servizio → Genera nuova chiave privata
# Aggiungi il JSON come secret FIREBASE_SERVICE_ACCOUNT su GitHub
```

---

## 9. Rollback

```bash
# Lista versioni precedenti
firebase hosting:versions:list

# Rollback all'ultima versione stabile
firebase hosting:rollback

# Rollback a versione specifica
firebase hosting:rollback --version VERSION_ID
```

---

## 10. Emulatore Hosting in locale

```bash
firebase emulators:start --only hosting
# App disponibile su http://localhost:5000

# Con functions
firebase emulators:start --only hosting,functions
```

---

## 11. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| `Error: Cannot deploy to Firebase — not in a Firebase app directory` | Esegui `firebase init` nella root del progetto |
| Build deployata ma vecchia versione mostrata | Hard refresh (`Ctrl+Shift+R`), controlla header `Cache-Control` |
| `404` su refresh di pagina SPA | Aggiungi la rewrite `"**" → "/index.html"` in `firebase.json` |
| Functions non si aggiornano | `firebase deploy --only functions` oppure controlla `functions/package.json` |
| Dominio custom `pending` da giorni | Verifica propagazione DNS con `dig` o `nslookup` |
| Variabili d'ambiente non disponibili | Usa `firebase functions:secrets:set` o `apphosting:secrets:set` |
| Deploy lento | Aggiungi `.firebaseignore` per escludere `node_modules`, `src`, test |

### `.firebaseignore` consigliato
```
**/node_modules
**/src
**/*.test.*
**/*.spec.*
.env*
README.md
```

---

## Riferimenti
- Firebase Hosting docs: https://firebase.google.com/docs/hosting
- Firebase App Hosting: https://firebase.google.com/docs/app-hosting
- Firebase CLI reference: https://firebase.google.com/docs/cli
- GitHub Actions deploy: https://github.com/FirebaseExtended/action-hosting-deploy
- Cloud Functions v2: https://firebase.google.com/docs/functions
