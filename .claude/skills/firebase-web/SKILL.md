---
name: firebase-web
description: >
  Use this skill whenever the user wants to integrate Firebase into a web
  application, especially React.js, Vite, or vanilla JavaScript projects.
  Triggers include: "Firebase web", "Firebase React", "Firestore web",
  "Firebase Auth web", "Firebase Hosting", "Firebase Storage web",
  "onAuthStateChanged", "signInWithPopup", "signInWithEmailAndPassword",
  "GoogleAuthProvider", "getFirestore", "collection", "addDoc", "onSnapshot",
  "getDownloadURL", "uploadBytesResumable", "initializeApp", or any combo of
  "Firebase" with "React", "web", "frontend", "Vite", "Next.js", "SPA".
  Also triggers for: Firebase Hosting deploy, Firebase Emulator Suite,
  real-time listeners on web, Firebase + React Query integration.
  Always use for Firebase + web — even for a single Firebase service in a
  web context, to ensure correct modular SDK v9+ setup and security rules.
---

# Firebase Web Integration Skill

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> - segui anche `git-workflow` (perimetro, branch, commit);
> - in caso di conflitto valgono, in ordine: `docs/requisiti.md` del progetto,
>   il profilo di stack (`stacks/<profilo>.md`), le skill di dominio
>   (`saas-gestionale`, `custom-app`, `phaser-game`…), poi questa skill;
> - nel **frontend** usa questa skill (SDK modulare, configurazione da variabili
>   `VITE_*`, app che si avvia anche senza configurazione); nel **backend** usa
>   `firebase-functions-backend` (Admin SDK);
> - Hosting e deploy: solo la fase di rilascio (skill `firebase-release`).

Guida completa per integrare **Firebase** in applicazioni web **React /
Vite / JavaScript**, usando l'**SDK modulare v9+** (tree-shakeable).

> **Differenza chiave rispetto al mobile:**
> Sul web si usa sempre l'SDK JS modulare (`firebase` package). Non esiste
> un equivalente di `@react-native-firebase`. Per Auth si possono usare
> popup o redirect invece dei provider nativi.

---

## 1. Setup Firebase — Progetto e SDK

### Installazione
```bash
npm install firebase
```

### Configurazione (`src/lib/firebase.ts`)
```ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getStorage, connectStorageEmulator } from "firebase/storage";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId:     import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Evita re-inizializzazione in hot reload (Vite / HMR)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const db      = getFirestore(app);
export const auth    = getAuth(app);
export const storage = getStorage(app);

// Analytics — solo in produzione/browser (non SSR)
export const analytics = isSupported().then(yes => yes ? getAnalytics(app) : null);

// Emulatori per sviluppo locale
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === "true") {
  connectFirestoreEmulator(db, "localhost", 8080);
  connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
  connectStorageEmulator(storage, "localhost", 9199);
}
```

### Variabili d'ambiente Vite (`.env.local`)
```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=myapp.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=myapp
VITE_FIREBASE_STORAGE_BUCKET=myapp.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abc123
VITE_FIREBASE_MEASUREMENT_ID=G-XXXXXXX
VITE_USE_EMULATOR=false
```

> **Sicurezza:** Le variabili `VITE_*` sono esposte nel bundle client.
> Usa sempre **Firestore Security Rules** e **Firebase Auth** per proteggere
> i dati — non affidarti alla segretezza della config client.

---

## 2. Authentication

### Email & Password
```ts
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import { auth } from "./lib/firebase";

// Registrazione
const { user } = await createUserWithEmailAndPassword(auth, email, password);
await updateProfile(user, { displayName: "Mario Rossi" });

// Login
await signInWithEmailAndPassword(auth, email, password);

// Logout
await signOut(auth);

// Reset password
await sendPasswordResetEmail(auth, email);
```

### Google Sign-In con Popup (web-friendly)
```ts
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from "firebase/auth";

const provider = new GoogleAuthProvider();
provider.addScope("profile");
provider.addScope("email");

// Popup (desktop)
const result = await signInWithPopup(auth, provider);
const credential = GoogleAuthProvider.credentialFromResult(result);
const user = result.user;

// Redirect (mobile web — più affidabile su Safari/WebView)
await signInWithRedirect(auth, provider);
// Poi all'avvio dell'app:
const result = await getRedirectResult(auth);
```

### GitHub / Microsoft / Facebook
```ts
import { GithubAuthProvider, OAuthProvider } from "firebase/auth";

const githubProvider = new GithubAuthProvider();
await signInWithPopup(auth, githubProvider);

const msProvider = new OAuthProvider("microsoft.com");
await signInWithPopup(auth, msProvider);
```

### AuthContext React
```tsx
// context/AuthContext.tsx
import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "../lib/firebase";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({ user: null, loading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {loading ? <FullScreenSpinner /> : children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
```

---

## 3. Firestore

### CRUD base
```ts
import {
  collection, doc,
  addDoc, setDoc, getDoc, getDocs,
  updateDoc, deleteDoc, writeBatch,
  onSnapshot, query, where, orderBy, limit,
  startAfter, serverTimestamp, increment,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "./lib/firebase";

// CREATE
const ref: DocumentReference = await addDoc(collection(db, "articles"), {
  title: "Hello Firebase",
  authorId: auth.currentUser!.uid,
  createdAt: serverTimestamp(),
  likes: 0,
});

// SET (sovrascrive, o merge parziale)
await setDoc(doc(db, "users", uid), { displayName: "Mario" }, { merge: true });

// READ
const snap = await getDoc(doc(db, "articles", ref.id));
const article = snap.exists() ? { id: snap.id, ...snap.data() } : null;

// QUERY con paginazione
const q = query(
  collection(db, "articles"),
  where("published", "==", true),
  orderBy("createdAt", "desc"),
  limit(10)
);
const snapshot = await getDocs(q);
const lastDoc = snapshot.docs[snapshot.docs.length - 1];

// Pagina successiva
const nextQ = query(q, startAfter(lastDoc));

// UPDATE atomico
await updateDoc(doc(db, "articles", ref.id), {
  likes: increment(1),       // atomico, sicuro per concorrenza
  updatedAt: serverTimestamp(),
});

// BATCH (più operazioni atomiche, max 500)
const batch = writeBatch(db);
batch.update(doc(db, "articles", id1), { published: true });
batch.delete(doc(db, "articles", id2));
await batch.commit();
```

### Real-time con onSnapshot (React Hook)
```tsx
// hooks/useArticles.ts
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { db } from "../lib/firebase";

export function useArticles() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const q = query(collection(db, "articles"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setArticles(snap.docs.map(d => ({ id: d.id, ...d.data() } as Article)));
        setLoading(false);
      },
      (err) => setError(err)
    );
    return unsub; // cleanup fondamentale!
  }, []);

  return { articles, loading, error };
}
```

### Integrazione con TanStack Query
```ts
// Usa queryClient.setQueryData dentro onSnapshot per bridging
useEffect(() => {
  const unsub = onSnapshot(collection(db, "articles"), (snap) => {
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    queryClient.setQueryData(["articles"], data);
  });
  return unsub;
}, []);
```

### Security Rules (esempi completi)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Helper functions
    function isAuth() { return request.auth != null; }
    function isOwner(uid) { return isAuth() && request.auth.uid == uid; }
    function isAdmin() {
      return isAuth() && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == "admin";
    }

    match /users/{userId} {
      allow read: if isAuth();
      allow create: if isOwner(userId);
      allow update: if isOwner(userId) || isAdmin();
      allow delete: if isAdmin();
    }

    match /articles/{articleId} {
      allow read: if resource.data.published == true || isAuth();
      allow create: if isAuth() && request.resource.data.authorId == request.auth.uid;
      allow update: if isOwner(resource.data.authorId) || isAdmin();
      allow delete: if isOwner(resource.data.authorId) || isAdmin();
    }
  }
}
```

---

## 4. Firebase Storage (web)

```ts
import {
  ref, uploadBytesResumable, getDownloadURL, deleteObject,
  type StorageReference,
} from "firebase/storage";
import { storage } from "./lib/firebase";

// Upload con progress tracking
function uploadWithProgress(
  file: File,
  path: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file);

    task.on(
      "state_changed",
      (snap) => onProgress?.(Math.round(snap.bytesTransferred / snap.totalBytes * 100)),
      reject,
      async () => resolve(await getDownloadURL(task.snapshot.ref))
    );
  });
}

// Esempio con input file React
async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
  const file = e.target.files?.[0];
  if (!file) return;
  const url = await uploadWithProgress(
    file,
    `uploads/${auth.currentUser!.uid}/${file.name}`,
    setProgress
  );
  await updateDoc(doc(db, "users", auth.currentUser!.uid), { avatarUrl: url });
}

// Delete
await deleteObject(ref(storage, `uploads/${uid}/old-file.jpg`));
```

---

## 5. Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase init hosting   # scegli progetto, dist/ come public dir, SPA: yes

# Build e deploy
npm run build
firebase deploy --only hosting

# Preview channel (staging)
firebase hosting:channel:deploy staging
```

### `firebase.json` per SPA React (routing client-side)
```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [{ "source": "**", "destination": "/index.html" }],
    "headers": [{
      "source": "**/*.@(js|css)",
      "headers": [{ "key": "Cache-Control", "value": "max-age=31536000" }]
    }]
  }
}
```

---

## 6. Firebase Emulator Suite (sviluppo locale)

```bash
firebase init emulators   # Auth: 9099, Firestore: 8080, Storage: 9199, Hosting: 5000
firebase emulators:start
# UI disponibile su http://localhost:4000
```

Imposta `VITE_USE_EMULATOR=true` nel `.env.local` per attivare la connessione
agli emulatori (vedi config nella sezione 1).

---

## 7. Cloud Functions (callable da web)

```bash
npm install firebase-functions
```

```ts
// functions/src/index.ts (backend)
import { onCall, HttpsError } from "firebase-functions/v2/https";

export const sendNotification = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Login required");
  const { userId, message } = request.data;
  // logica...
  return { success: true };
});

// Client React
import { getFunctions, httpsCallable } from "firebase/functions";
const functions = getFunctions(app);
const sendNotification = httpsCallable(functions, "sendNotification");
const result = await sendNotification({ userId: "abc", message: "Ciao!" });
```

---

## 8. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| `auth/popup-blocked` | Usa `signInWithRedirect` su mobile web / Safari |
| `Missing or insufficient permissions` | Controlla Security Rules in console o emulatore |
| `quota-exceeded` in development | Usa gli emulatori Firebase locali |
| Dati non aggiornati (stale) | Verifica di fare `unsubscribe` agli `onSnapshot` al cleanup |
| CORS con Storage | Configura `cors.json` e `gsutil cors set cors.json gs://...` |
| Analytics non funziona | Blockers ADBlock — normale in dev, usa debug mode |
| `getApps().length` sempre 0 | Assicurati che `firebase.ts` venga importato una volta sola |

---

## Riferimenti
- Firebase JS SDK (modular): https://firebase.google.com/docs/web/modular-upgrade
- Firestore: https://firebase.google.com/docs/firestore
- Auth web: https://firebase.google.com/docs/auth/web/start
- Hosting: https://firebase.google.com/docs/hosting
- Emulator Suite: https://firebase.google.com/docs/emulator-suite
- Security Rules: https://firebase.google.com/docs/rules
