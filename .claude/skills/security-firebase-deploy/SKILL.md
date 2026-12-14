---
name: security-firebase-deploy
description: >
  Use this skill whenever the user asks about security, hardening, or
  best practices for Firebase deployments. Triggers include: "Firebase
  security", "Firestore security rules", "Firebase Auth security",
  "Firebase Storage rules", "secure Firebase", "Firebase permissions",
  "Firebase RBAC", "Firebase admin privileges", "Cloud Functions security",
  "Firebase API key exposed", "Firebase project hardening", "Firebase
  abuse prevention", "Firebase rate limiting", "App Check Firebase",
  "Firebase audit log", "secure Firebase Hosting", "Firebase CSP",
  "Firebase environment secrets", "Firebase service account security".
  Always use alongside firebase-deploy or firebase-web when security
  topics arise — even simple questions like "are my Firestore rules safe"
  or "my Firebase API key is on GitHub".
---

# Security Best Practices — Firebase Deploy

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> - segui anche `git-workflow` (perimetro, branch, commit);
> - in caso di conflitto valgono, in ordine: `docs/requisiti.md` del progetto,
>   il profilo di stack (`stacks/<profilo>.md`), le skill di dominio
>   (`saas-gestionale`, `custom-app`, `phaser-game`…), poi questa skill;
> - ogni modifica a `firestore.rules` o `storage.rules` richiede test con
>   l'emulatore (`@firebase/rules-unit-testing`) e passa dal controllo del revisore;
> - l'account di servizio del deploy ha solo i ruoli minimi indicati nel README del kit.

Guida alla sicurezza per progetti Firebase: Security Rules, App Check,
autenticazione, Cloud Functions, Hosting e gestione segreti.

> **Principio guida:** _"La config Firebase client è pubblica by design —
> la sicurezza reale sta nelle Security Rules e nell'autenticazione."_
> L'API key Firebase nel frontend non è un segreto: chiunque può vederla.
> Quello che protegge i tuoi dati sono le Firestore/Storage Security Rules.

---

## 1. Firestore Security Rules

### ❌ Regole aperte — MAI in produzione
```js
// PERICOLOSO — chiunque legge e scrive tutto
match /{document=**} {
  allow read, write: if true;
}
```

### ✅ Struttura consigliata con helper functions
```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // ── Helper functions ──────────────────────────────────────────
    function isAuth() {
      return request.auth != null;
    }
    function isOwner(uid) {
      return isAuth() && request.auth.uid == uid;
    }
    function isAdmin() {
      return isAuth() &&
        get(/databases/$(database)/documents/users/$(request.auth.uid))
          .data.role == "admin";
    }
    function isVerifiedEmail() {
      return isAuth() && request.auth.token.email_verified == true;
    }
    function validString(field, min, max) {
      return field is string && field.size() >= min && field.size() <= max;
    }
    function notUpdating(field) {
      return !(field in request.resource.data) ||
        request.resource.data[field] == resource.data[field];
    }

    // ── Users ─────────────────────────────────────────────────────
    match /users/{userId} {
      allow get: if isOwner(userId) || isAdmin();
      allow list: if isAdmin();
      allow create: if isOwner(userId)
        && validString(request.resource.data.displayName, 2, 100)
        && request.resource.data.role == "user"; // non puoi auto-assegnarti admin
      allow update: if isOwner(userId)
        && notUpdating("role")   // non puoi cambiare il tuo ruolo
        && notUpdating("email"); // email solo via Firebase Auth
      allow delete: if isAdmin();
    }

    // ── Posts ─────────────────────────────────────────────────────
    match /posts/{postId} {
      allow read: if resource.data.published == true || isOwner(resource.data.authorId);
      allow create: if isAuth() && isVerifiedEmail()
        && request.resource.data.authorId == request.auth.uid
        && validString(request.resource.data.title, 3, 200)
        && validString(request.resource.data.content, 1, 50000);
      allow update: if isOwner(resource.data.authorId)
        && notUpdating("authorId")
        && notUpdating("createdAt");
      allow delete: if isOwner(resource.data.authorId) || isAdmin();
    }

    // ── Blocca tutto il resto ─────────────────────────────────────
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### Test delle Security Rules (locale)
```bash
firebase emulators:start --only firestore

# Usa @firebase/rules-unit-testing nel tuo test suite
npm install -D @firebase/rules-unit-testing
```

```ts
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";

const env = await initializeTestEnvironment({ projectId: "test", firestore: {} });

test("utente non autenticato non può leggere i profili", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(db.collection("users").doc("uid1").get());
});

test("utente può leggere solo il proprio profilo", async () => {
  const db = env.authenticatedContext("uid1").firestore();
  await assertSucceeds(db.collection("users").doc("uid1").get());
  await assertFails(db.collection("users").doc("uid2").get());
});
```

---

## 2. Firebase Storage Security Rules

```js
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {

    // Helper
    function isAuth() { return request.auth != null; }
    function isOwner(uid) { return isAuth() && request.auth.uid == uid; }
    function isImage() {
      return request.resource.contentType.matches("image/(jpeg|png|webp|gif)");
    }
    function isUnder5MB() {
      return request.resource.size < 5 * 1024 * 1024;
    }

    // Avatar utenti — solo proprietario può scrivere, tutti possono leggere
    match /avatars/{userId}/{fileName} {
      allow read: if true;
      allow write: if isOwner(userId) && isImage() && isUnder5MB();
      allow delete: if isOwner(userId);
    }

    // Documenti privati — solo il proprietario
    match /private/{userId}/{allPaths=**} {
      allow read, write: if isOwner(userId);
    }

    // Nessun accesso di default
    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 3. Firebase App Check (anti-abuso)

App Check verifica che le richieste a Firestore/Storage arrivino
effettivamente dalla tua app, non da script o bot.

```bash
# Attiva App Check nella Firebase Console:
# Build → App Check → Registra app
# - Web: reCAPTCHA Enterprise (produzione) o reCAPTCHA v3
# - Android: Play Integrity
# - iOS: DeviceCheck / App Attest
```

```ts
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";

// Attiva PRIMA di usare Firestore/Storage
const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider("YOUR_RECAPTCHA_SITE_KEY"),
  isTokenAutoRefreshEnabled: true,
});
```

> Dopo aver attivato App Check, puoi impostare enforcement nella Console
> Firebase per bloccare le richieste prive di token valido.

---

## 4. Firebase Authentication — hardening

```ts
// ✅ Abilita Email Verification obbligatoria
// Non permettere azioni sensibili senza email verificata
if (!auth.currentUser?.emailVerified) {
  await sendEmailVerification(auth.currentUser!);
  throw new Error("Verifica prima la tua email");
}

// ✅ Imposta email verificata come requisito nelle Security Rules
// (vedi notUpdating email_verified in sezione 1)
```

### Firebase Console — impostazioni consigliate
```
Authentication → Settings:
  ✅ Abilita "Email enumeration protection" (nasconde se email esiste)
  ✅ Configura dominio autorizzato (rimuovi localhost in produzione)
  ✅ Imposta password policy (min 8 caratteri, complessità)
  ✅ Abilita MFA per ruoli admin (Phone o TOTP)

Authentication → Providers:
  ✅ Disabilita provider non usati (anonimo, telefono se non serve)
```

---

## 5. Cloud Functions — sicurezza

```ts
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onRequest } from "firebase-functions/v2/https";
import { getAuth } from "firebase-admin/auth";

// ✅ Callable Functions — verifica auth automatica
export const sensitiveAction = onCall(
  {
    enforceAppCheck: true,  // richiede App Check token
    region: "europe-west1",
    timeoutSeconds: 30,
    memory: "256MiB",
  },
  async (request) => {
    // Auth verificata automaticamente
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required");

    // Verifica ruolo custom claim
    const { role } = request.auth.token;
    if (role !== "admin") throw new HttpsError("permission-denied", "Admins only");

    // Valida input
    const { targetUid } = request.data;
    if (typeof targetUid !== "string" || !/^[a-zA-Z0-9]{28}$/.test(targetUid)) {
      throw new HttpsError("invalid-argument", "Invalid targetUid");
    }

    // Logica sicura...
    return { success: true };
  }
);

// ✅ HTTP Functions — verifica manuale del token
export const apiEndpoint = onRequest(async (req, res) => {
  const authHeader = req.headers.authorization ?? "";
  const token = authHeader.replace("Bearer ", "");

  try {
    const decoded = await getAuth().verifyIdToken(token);
    if (!decoded.admin) { res.status(403).json({ error: "Forbidden" }); return; }
  } catch {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  // procedi
});
```

---

## 6. Custom Claims — gestione ruoli sicura

I Custom Claims vengono impostati **solo lato server** (Admin SDK o
Cloud Functions) — mai dal client.

```ts
// ✅ Cloud Function per promuovere un utente ad admin
export const setAdminRole = onCall(
  { enforceAppCheck: true },
  async (request) => {
    // Solo gli admin esistenti possono promuovere altri
    if (request.auth?.token?.role !== "admin") {
      throw new HttpsError("permission-denied", "Forbidden");
    }
    const { uid } = request.data;
    await getAuth().setCustomUserClaims(uid, { role: "admin" });
    return { success: true };
  }
);

// Il client legge il ruolo dal token (dopo refresh)
await auth.currentUser?.getIdToken(true); // forza refresh del token
const { claims } = await auth.currentUser?.getIdTokenResult();
console.log(claims.role); // "admin"
```

---

## 7. Variabili d'ambiente e segreti nelle Functions

```bash
# ✅ Firebase Secret Manager (v2 functions) — per segreti sensibili
firebase functions:secrets:set STRIPE_SECRET_KEY
firebase functions:secrets:set SENDGRID_API_KEY

# Accesso nella function
```

```ts
import { defineSecret } from "firebase-functions/params";

const stripeKey = defineSecret("STRIPE_SECRET_KEY");

export const createPayment = onCall(
  { secrets: [stripeKey] },  // funzione riceve solo i segreti dichiarati
  async (request) => {
    const stripe = new Stripe(stripeKey.value());
    // ...
  }
);
```

---

## 8. Firebase Hosting — Security Headers

```json
// firebase.json — headers di sicurezza su Hosting
{
  "hosting": {
    "headers": [
      {
        "source": "**",
        "headers": [
          { "key": "X-Frame-Options",          "value": "DENY" },
          { "key": "X-Content-Type-Options",   "value": "nosniff" },
          { "key": "X-XSS-Protection",         "value": "1; mode=block" },
          { "key": "Referrer-Policy",          "value": "strict-origin-when-cross-origin" },
          { "key": "Permissions-Policy",       "value": "camera=(), microphone=(), geolocation=()" },
          { "key": "Strict-Transport-Security","value": "max-age=31536000; includeSubDomains; preload" },
          {
            "key": "Content-Security-Policy",
            "value": "default-src 'self'; script-src 'self' https://www.gstatic.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://*.firebaseio.com https://*.googleapis.com; frame-ancestors 'none';"
          }
        ]
      },
      {
        "source": "**/*.@(js|css|woff2)",
        "headers": [
          { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
        ]
      }
    ]
  }
}
```

---

## 9. Service Account e IAM

```bash
# ✅ Principio del minimo privilegio per service account
# Nella Console: IAM & Admin → Service Accounts

# Per CI/CD deploy: ruolo "Firebase Hosting Admin" (non Project Owner)
# Per Admin SDK: ruolo "Firebase Admin SDK Administrator Service Agent"

# ❌ NON committare mai il file JSON della service account
echo "*.json" >> .gitignore  # attenzione: troppo aggressivo
echo "service-account.json" >> .gitignore

# ✅ In produzione usa Application Default Credentials
# (su Cloud Run / GCE viene iniettato automaticamente)
# Non serve inizializzare l'SDK con il file JSON:
import { initializeApp } from "firebase-admin/app";
initializeApp(); // usa ADC automaticamente
```

---

## 10. Checklist sicurezza — Firebase

```
✅ Security Rules: nessuna regola allow read,write: if true
✅ Security Rules testate con @firebase/rules-unit-testing
✅ Storage Rules: validazione contentType e dimensione file
✅ App Check abilitato (reCAPTCHA web, Play Integrity Android)
✅ Email Enumeration Protection abilitata
✅ Provider Auth non usati disabilitati
✅ Custom Claims gestiti solo lato server
✅ Segreti Functions via Secret Manager (non env vars in chiaro)
✅ Cloud Functions con enforceAppCheck: true
✅ Security Headers su Firebase Hosting (CSP, HSTS, X-Frame)
✅ Service account JSON non committato
✅ IAM: principio del minimo privilegio per ogni service account
✅ Emulator Suite usato per testare localmente prima del deploy
```

---

## Riferimenti
- Firestore Security Rules: https://firebase.google.com/docs/firestore/security/get-started
- Firebase App Check: https://firebase.google.com/docs/app-check
- Secret Manager in Functions: https://firebase.google.com/docs/functions/config-env
- Security Rules Unit Testing: https://firebase.google.com/docs/firestore/security/test-rules-emulator
- Firebase Auth: https://firebase.google.com/docs/auth/admin/custom-claims
