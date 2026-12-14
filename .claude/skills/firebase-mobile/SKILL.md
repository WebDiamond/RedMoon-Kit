---
name: firebase-mobile
description: >
  Use this skill whenever the user wants to integrate Firebase into a mobile
  app, especially React Native or Expo projects. Triggers include any mention
  of: "Firebase", "Firestore", "Firebase Auth", "Firebase Storage",
  "Realtime Database", "Cloud Functions", "FCM" (Firebase Cloud Messaging),
  "Firebase Analytics", "React Native Firebase", "@react-native-firebase",
  "firebase/app", "onAuthStateChanged", "signInWithEmailAndPassword",
  "getFirestore", "collection", "addDoc", "onSnapshot", "getDownloadURL",
  "uploadBytes", or any combination of "Firebase" with mobile/React Native/Expo.
  Also triggers when the user asks about: mobile authentication (Google Sign-In,
  Apple Sign-In, phone OTP), real-time data sync on mobile, push notifications
  via FCM, or offline persistence in mobile apps.
  Always use this skill for Firebase + mobile — even if the user only mentions
  one Firebase service, load this skill to provide correct setup and avoid
  common React Native/Expo configuration pitfalls.
---

# Firebase Mobile Integration Skill

Guida completa per integrare **Firebase** in app mobile **React Native / Expo**,
coprendo Authentication, Firestore, Storage, Cloud Messaging e altro.

> **Due approcci principali:**
> - **`@react-native-firebase`** — SDK nativa, più performante, richiede bare
>   workflow o Expo Dev Client (config plugin disponibile)
> - **`firebase` JS SDK (v9+ modular)** — funziona nel managed workflow Expo,
>   leggermente meno ottimizzata ma più semplice da configurare

## 0. Regole del kit redmoon (prevalgono sul resto della skill)

- Nel kit si usa il **`firebase` JS SDK modulare** (funziona con Expo e con le
  build EAS senza codice nativo). `@react-native-firebase` (§8) solo se un
  ticket chiede funzioni native non disponibili nel JS SDK (es. Crashlytics):
  in quel caso serve il config plugin e una build di sviluppo, da segnalare.
- **Stesso progetto Firebase del web**: stesse Cloud Functions (`app/backend`),
  stesse regole Firestore e Storage. L'app mobile **non** cambia regole né
  backend: se serve, chiede una Story backend.
- Autenticazione: `initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })`
  per mantenere la sessione; login Google con `expo-auth-session` **e** Sign in
  with Apple (`expo-apple-authentication` + `OAuthProvider("apple.com")`) per la
  linea guida 4.8 (skill `mobile-store-compliance` §2).
- Operazioni che cambiano stati, importi o permessi: **callable** del Backend,
  mai scritture dirette dal client.
- Notifiche push con `expo-notifications` (token Expo salvato dal Backend);
  richiesta del permesso nel contesto.
- File: skill `firebase-storage` (percorsi per utente, tipi e dimensioni).

---

## 1. Setup del progetto Firebase

### Creare il progetto su Firebase Console
1. Vai su https://console.firebase.google.com
2. "Aggiungi progetto" → scegli nome → (opzionale) abilita Analytics
3. Aggiungi app iOS e/o Android:
   - **Android**: inserisci il package name (es. `com.yourname.myapp`)
   - **iOS**: inserisci il Bundle ID (es. `com.yourname.myapp`)
4. Scarica:
   - `google-services.json` (Android) → metti in `android/app/`
   - `GoogleService-Info.plist` (iOS) → metti in `ios/MyApp/`

---

## 2. Firebase JS SDK (Expo Managed Workflow)

### Installazione
```bash
npx expo install firebase
```

### Configurazione (`lib/firebase.ts`)
```ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Evita re-inizializzazione in hot reload
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
```

### Variabili d'ambiente (`.env`)
```
EXPO_PUBLIC_FIREBASE_API_KEY=AIza...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=myapp.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=myapp
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=myapp.appspot.com
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
EXPO_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abc123
```

> **Sicurezza:** I valori `EXPO_PUBLIC_*` sono visibili nel bundle client.
> Proteggi i dati sensibili con **Firestore Security Rules** e **Firebase Auth**.

---

## 3. Authentication

### Email & Password
```ts
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { auth } from "./lib/firebase";

// Registrazione
await createUserWithEmailAndPassword(auth, email, password);

// Login
await signInWithEmailAndPassword(auth, email, password);

// Logout
await signOut(auth);

// Listener stato auth (metti in un Context/Provider)
useEffect(() => {
  const unsub = onAuthStateChanged(auth, (user) => {
    setUser(user ?? null);
  });
  return unsub; // cleanup
}, []);
```

### Context Pattern (AuthContext.tsx)
```tsx
import { createContext, useContext, useEffect, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import { auth } from "../lib/firebase";

const AuthContext = createContext<{ user: User | null }>({ user: null });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return unsub;
  }, []);

  return <AuthContext.Provider value={{ user }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
```

### Google Sign-In (con expo-auth-session)
```bash
npx expo install expo-auth-session expo-crypto
```
```ts
import * as Google from "expo-auth-session/providers/google";
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";

const [request, response, promptAsync] = Google.useAuthRequest({
  iosClientId: "YOUR_IOS_CLIENT_ID",
  androidClientId: "YOUR_ANDROID_CLIENT_ID",
  webClientId: "YOUR_WEB_CLIENT_ID",
});

useEffect(() => {
  if (response?.type === "success") {
    const { id_token } = response.params;
    const credential = GoogleAuthProvider.credential(id_token);
    signInWithCredential(auth, credential);
  }
}, [response]);
```

---

## 4. Firestore

### CRUD base
```ts
import {
  collection, doc,
  addDoc, setDoc, getDoc, getDocs,
  updateDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./lib/firebase";

// CREATE
const ref = await addDoc(collection(db, "posts"), {
  title: "Hello",
  createdAt: serverTimestamp(),
  userId: auth.currentUser?.uid,
});

// READ (singolo documento)
const snap = await getDoc(doc(db, "posts", ref.id));
const data = snap.exists() ? snap.data() : null;

// UPDATE (merge parziale)
await updateDoc(doc(db, "posts", ref.id), { title: "Updated" });

// DELETE
await deleteDoc(doc(db, "posts", ref.id));

// QUERY
const q = query(
  collection(db, "posts"),
  where("userId", "==", auth.currentUser?.uid),
  orderBy("createdAt", "desc"),
  limit(10)
);
const snaps = await getDocs(q);
const posts = snaps.docs.map(d => ({ id: d.id, ...d.data() }));
```

### Real-time listener (onSnapshot)
```ts
useEffect(() => {
  const q = query(collection(db, "messages"), orderBy("createdAt"));
  const unsub = onSnapshot(q, (snapshot) => {
    const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    setMessages(msgs);
  });
  return unsub; // importante: cleanup!
}, []);
```

### Firestore Security Rules (esempio)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Solo l'utente autenticato può leggere/scrivere i propri dati
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    // Post: lettura pubblica, scrittura solo autenticati
    match /posts/{postId} {
      allow read: if true;
      allow write: if request.auth != null;
    }
  }
}
```

---

## 5. Firebase Storage

```ts
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { storage } from "./lib/firebase";

// Upload (da URI locale — usa expo-image-picker o expo-document-picker)
async function uploadFile(uri: string, path: string) {
  const response = await fetch(uri);
  const blob = await response.blob();
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob);
  const url = await getDownloadURL(storageRef);
  return url;
}

// Esempio con expo-image-picker
import * as ImagePicker from "expo-image-picker";

const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
if (!result.canceled) {
  const url = await uploadFile(
    result.assets[0].uri,
    `avatars/${auth.currentUser?.uid}.jpg`
  );
}

// Delete
await deleteObject(ref(storage, `avatars/${uid}.jpg`));
```

---

## 6. Push Notifications (FCM) con Expo

Per le notifiche push in Expo managed workflow si usa **expo-notifications**
con il server FCM.

```bash
npx expo install expo-notifications expo-device
```

```ts
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";

async function registerForPushNotifications() {
  if (!Device.isDevice) return null; // non funziona su emulatore

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") return null;

  const token = await Notifications.getExpoPushTokenAsync({
    projectId: "YOUR_EAS_PROJECT_ID",
  });

  // Salva il token su Firestore per uso server-side
  await updateDoc(doc(db, "users", auth.currentUser!.uid), {
    expoPushToken: token.data,
  });

  return token.data;
}
```

---

## 7. Offline Persistence

```ts
import { enableIndexedDbPersistence } from "firebase/firestore";

// Chiama dopo initializeApp, una volta sola
enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === "failed-precondition") {
    // Più tab aperte — persiste solo nel primo
  } else if (err.code === "unimplemented") {
    // Browser non supporta IndexedDB
  }
});
```

> Su React Native, usa `@react-native-firebase/firestore` per la persistenza
> offline nativa — più robusta dell'implementazione JS SDK.

---

## 8. `@react-native-firebase` (bare workflow / Expo Dev Client)

Quando serve massima performance o accesso a feature native avanzate:

```bash
npx expo install @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/firestore
```

**`app.json` — plugin**
```json
{
  "expo": {
    "plugins": [
      "@react-native-firebase/app",
      "@react-native-firebase/auth"
    ]
  }
}
```

```ts
import auth from "@react-native-firebase/auth";
import firestore from "@react-native-firebase/firestore";

// Auth
await auth().signInWithEmailAndPassword(email, password);
auth().onAuthStateChanged(user => setUser(user));

// Firestore
const snap = await firestore().collection("posts").get();
```

> Richiede `google-services.json` e `GoogleService-Info.plist` nel posto giusto
> e una build nativa (`eas build` o `expo run:android`).

---

## 9. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| `auth/network-request-failed` | Controlla la config `authDomain` e il network dell'emulatore |
| `FirebaseError: Missing or insufficient permissions` | Aggiorna le Security Rules in console |
| Token non aggiornato dopo login | Usa `onAuthStateChanged` invece di controllare `currentUser` direttamente |
| Upload Storage fallisce su iOS | Aggiungi `NSPhotoLibraryUsageDescription` in `app.json` > `infoPlist` |
| Hot reload resetta auth state | Usa `getApps().length === 0` nel init per evitare re-istanziazione |
| FCM non arriva su iOS | Verifica il certificato APNs su Firebase Console |

---

## Riferimenti
- Firebase JS SDK docs: https://firebase.google.com/docs/web/modular-upgrade
- React Native Firebase: https://rnfirebase.io
- Firestore Security Rules: https://firebase.google.com/docs/firestore/security/get-started
- Firebase Auth: https://firebase.google.com/docs/auth
- FCM con Expo: https://docs.expo.dev/push-notifications/push-notifications-setup
