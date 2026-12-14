---
name: security-expo-mobile
description: >
  Use this skill whenever the user asks about security, hardening, or
  vulnerabilities in an Expo or React Native mobile application. Triggers
  include: "Expo security", "React Native security", "mobile app security",
  "secure storage Expo", "expo-secure-store", "JWT mobile", "token mobile
  storage", "certificate pinning React Native", "jailbreak detection",
  "root detection Expo", "deep link security", "Expo permissions security",
  "obfuscation React Native", "reverse engineering mobile", "secure API
  calls mobile", "HTTPS mobile", "sensitive data mobile", "biometric auth
  Expo", "TouchID FaceID Expo", "secure config Expo", "API key mobile",
  "secrets in app bundle", "mobile OWASP". Always use this skill alongside
  expo-mobile when the conversation touches on security — even seemingly
  minor questions like "where do I store the user token on mobile".
---

# Security Best Practices — Expo Mobile (React Native)

Guida alla sicurezza per app mobile con Expo e React Native, coprendo
storage sicuro, API keys, deep link, biometria, jailbreak detection e OWASP.

> **Principio guida:** _"Assume il device compromesso."_
> Su mobile l'attaccante può avere accesso fisico al device, fare il
> reverse engineering dell'APK/IPA, o operare su un device jailbroken/rooted.
> Non conservare segreti nell'app — e proteggere ciò che non puoi evitare.

## 0. Regole del kit redmoon (prevalgono sul resto della skill)

- Token e dati sensibili solo in `expo-secure-store`; nessun segreto in
  `app.config.ts`, `extra` o variabili `EXPO_PUBLIC_*` (il revisore blocca
  le chiavi dall'aspetto segreto in `extra`).
- Le chiavi web di Firebase sono pubbliche: la protezione sono le **regole** e
  **App Check** (provider App Attest su iOS, Play Integrity su Android).
- Il "Bitcode" citato al §7 non esiste più (Apple l'ha rimosso con Xcode 14):
  ignoralo. L'offuscamento Android (R8) si abilita con `expo-build-properties`
  solo se il ticket lo chiede, con test sulla build di anteprima.
- Rilevamento jailbreak/root (§5) solo se richiesto dai requisiti (es. app
  bancarie): non deve impedire l'uso normale né la revisione degli store.
- Deep link: preferisci Universal Links / App Links (dominio verificato); mai
  azioni distruttive o pagamenti avviati da un link senza conferma dell'utente.
- Permessi e privacy: regole della skill `mobile-store-compliance` §5.

---

## 1. Storage sicuro dei token

### ❌ Cosa NON usare
```tsx
// PERICOLOSO — testo in chiaro, accessibile a chiunque
AsyncStorage.setItem("token", jwt);

// PERICOLOSO — bundle JavaScript, in chiaro nel file
const API_KEY = "sk-live-abc123";
```

### ✅ `expo-secure-store` — keychain iOS / Keystore Android
```bash
npx expo install expo-secure-store
```

```tsx
import * as SecureStore from "expo-secure-store";

// Salva (cifrato con AES-256)
await SecureStore.setItemAsync("auth_token", token, {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  // Opzioni iOS Keychain:
  // WHEN_UNLOCKED — accessibile solo con device sbloccato (default)
  // WHEN_UNLOCKED_THIS_DEVICE_ONLY — non migra su iCloud Backup
  // AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY — sopravvive al reboot, non migra
});

// Leggi
const token = await SecureStore.getItemAsync("auth_token");

// Elimina (es. logout)
await SecureStore.deleteItemAsync("auth_token");
```

> **Limite:** SecureStore accetta solo stringhe. Per oggetti: `JSON.stringify`.
> Dimensione massima per voce: **2048 byte**.

---

## 2. API keys e segreti — non nell'app bundle

```tsx
// ❌ PERICOLOSO — chiunque può estrarre l'APK e leggere il bundle JS
const STRIPE_SECRET = "sk_live_abc123";  // MAI nel codice client
const OPENAI_KEY = "sk-...";             // MAI nel codice client

// ✅ SOLUZIONE 1: le API key vanno sul backend
// Il mobile chiama il TUO backend che chiama servizi terzi
const res = await fetch("https://api.myapp.com/ai/complete", {
  method: "POST",
  headers: { Authorization: `Bearer ${await SecureStore.getItemAsync("token")}` },
  body: JSON.stringify({ prompt }),
});

// ✅ SOLUZIONE 2: variabili EAS (solo build-time, non runtime-sensitive)
// Per config pubblica (es. Firebase project ID) usa app.config.js + EAS secrets
// eas secret:create --scope project --name FIREBASE_API_KEY --value "AIza..."
```

### `app.config.js` — config pubblica in modo sicuro
```js
// Valori non sensibili esposti all'app
export default {
  expo: {
    extra: {
      apiUrl: process.env.API_URL ?? "https://api.myapp.com",
      firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
      // ❌ MAI mettere qui: secret JWT, chiavi private, password
    },
  },
};

// Accesso nell'app
import Constants from "expo-constants";
const apiUrl = Constants.expoConfig?.extra?.apiUrl;
```

---

## 3. Comunicazione di rete sicura

### ✅ HTTPS obbligatorio
```tsx
// ✅ Sempre HTTPS — non HTTP
const API_URL = "https://api.myapp.com";  // ok
// const API_URL = "http://...";          // ❌ mai in produzione
```

### ✅ Certificate Pinning (avanzato)
Impedisce attacchi MITM anche con proxy intercettanti (es. Charles Proxy).

```bash
npm install react-native-ssl-pinning
# Oppure con expo-dev-client:
npx expo install @hapi/topo  # dipendenza
```

```tsx
import { fetch } from "react-native-ssl-pinning";

const response = await fetch("https://api.myapp.com/data", {
  method: "GET",
  sslPinning: {
    certs: ["cert_sha256_base64_hash"],  // hash SHA256 del certificato pubblico
  },
  headers: { Authorization: `Bearer ${token}` },
});
```

> Per Expo managed workflow senza certificate pinning nativo, assicurati
> almeno che il backend abbia HSTS e certificati validi.

### ✅ Timeout e gestione errori di rete
```tsx
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 10_000); // 10s

try {
  const res = await fetch("https://api.myapp.com/data", {
    signal: controller.signal,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
} finally {
  clearTimeout(timeoutId);
}
```

---

## 4. Autenticazione biometrica

```bash
npx expo install expo-local-authentication
```

```tsx
import * as LocalAuthentication from "expo-local-authentication";

async function authenticateWithBiometrics(): Promise<boolean> {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const isEnrolled = await LocalAuthentication.isEnrolledAsync();

  if (!hasHardware || !isEnrolled) return false;

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Accedi con Face ID o impronta digitale",
    fallbackLabel: "Usa il PIN",
    cancelLabel: "Annulla",
    disableDeviceFallback: false,  // permetti PIN come fallback
  });

  return result.success;
}

// Uso: sblocco app con biometria + token da SecureStore
async function unlockApp() {
  const authenticated = await authenticateWithBiometrics();
  if (!authenticated) return;
  const token = await SecureStore.getItemAsync("auth_token");
  // procedi con il token
}
```

---

## 5. Jailbreak e Root Detection

```bash
npm install jail-monkey
```

```tsx
import JailMonkey from "jail-monkey";

function checkDeviceSecurity(): void {
  if (JailMonkey.isJailBroken()) {
    Alert.alert(
      "Device non sicuro",
      "Questa app non può essere eseguita su dispositivi jailbroken o rooted.",
      [{ text: "Chiudi", onPress: () => BackHandler.exitApp() }],
      { cancelable: false }
    );
  }

  if (JailMonkey.canMockLocation()) {
    // Falsa posizione GPS rilevata
    console.warn("Mock location detected");
  }

  if (__DEV__ === false && JailMonkey.isDebuggedMode()) {
    // App in produzione con debugger attaccato
    Alert.alert("Debug non permesso in produzione");
  }
}
```

> ⚠️ La jailbreak detection non è infallibile — un attaccante motivato
> può bypassarla. Usarla come deterrente, non come unica difesa.

---

## 6. Deep Link sicuri

I deep link non validati possono essere usati per attacchi di Open Redirect
o per iniettare parametri malevoli.

```tsx
import * as Linking from "expo-linking";
import { router } from "expo-router";

// ✅ Valida SEMPRE l'URL prima di navigare
const ALLOWED_SCHEMES = ["myapp://", "https://myapp.com"];

function handleDeepLink(url: string): void {
  const isAllowed = ALLOWED_SCHEMES.some(scheme => url.startsWith(scheme));
  if (!isAllowed) {
    console.warn(`Deep link rifiutato: ${url}`);
    return;
  }
  const parsed = Linking.parse(url);

  // Valida i parametri — non fidarti ciecamente dei query params
  if (parsed.path === "reset-password") {
    const token = parsed.queryParams?.token;
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      console.warn("Token reset non valido");
      return;
    }
    router.push({ pathname: "/reset-password", params: { token } });
  }
}

useEffect(() => {
  const sub = Linking.addEventListener("url", ({ url }) => handleDeepLink(url));
  return () => sub.remove();
}, []);
```

### `app.json` — usa Universal Links (HTTPS) invece di custom scheme
```json
{
  "expo": {
    "ios": {
      "associatedDomains": ["applinks:myapp.com"]
    },
    "android": {
      "intentFilters": [{
        "action": "VIEW",
        "autoVerify": true,
        "data": [{ "scheme": "https", "host": "myapp.com" }],
        "category": ["BROWSABLE", "DEFAULT"]
      }]
    }
  }
}
```

---

## 7. Oscuramento codice e build sicura

```bash
# EAS Build gestisce automaticamente:
# - ProGuard/R8 per Android (minificazione e offuscamento)
# - Bitcode per iOS

# eas.json — abilita offuscamento in produzione
```

```json
{
  "build": {
    "production": {
      "android": {
        "gradleCommand": ":app:bundleRelease",
        "buildType": "app-bundle"
      }
    }
  }
}
```

> Non affidarti all'offuscamento come unica difesa — un attaccante
> determinato può sempre fare il reverse engineering. I segreti
> non devono mai stare nel bundle.

---

## 8. Permessi — principio del minimo privilegio

```json
// app.json — richiedi SOLO i permessi necessari
{
  "expo": {
    "android": {
      "permissions": [
        "CAMERA",
        "READ_EXTERNAL_STORAGE"
        // ❌ Non aggiungere RECORD_AUDIO se non usi l'audio
        // ❌ Non aggiungere ACCESS_FINE_LOCATION se basta COARSE
      ]
    },
    "ios": {
      "infoPlist": {
        "NSCameraUsageDescription": "Per scansionare i QR code",
        "NSPhotoLibraryUsageDescription": "Per caricare il tuo avatar"
        // ❌ Non aggiungere NSLocationAlwaysUsageDescription se basta WhenInUse
      }
    }
  }
}
```

```tsx
// ✅ Richiedi i permessi solo quando servono, non all'avvio
async function takePicture() {
  const { status } = await Camera.requestCameraPermissionsAsync();
  if (status !== "granted") {
    Alert.alert("Permesso negato", "Abilita la fotocamera nelle impostazioni");
    return;
  }
  // procedi
}
```

---

## 9. Dati sensibili — cosa NON loggare

```tsx
// ❌ PERICOLOSO — token e password nei log (visibili su Sentry, Crashlytics, ecc.)
console.log("User logged in:", user.email, token);
console.log("Card:", cardNumber);

// ✅ Log senza dati sensibili
console.log("User logged in:", user.id);

// ✅ Disabilita i log in produzione
if (!__DEV__) {
  console.log = () => {};
  console.warn = () => {};
  // mantieni console.error per crash reporting
}
```

---

## 10. Checklist sicurezza — Expo Mobile

```
✅ Token e segreti in expo-secure-store (mai AsyncStorage)
✅ Nessuna API key privata nel bundle JS
✅ Tutte le chiamate API su HTTPS
✅ Timeout su ogni fetch (AbortController)
✅ Deep link validati (schema + parametri)
✅ Universal Links (HTTPS) anziché custom scheme dove possibile
✅ Jailbreak/root detection (deterrente)
✅ Autenticazione biometrica per operazioni sensibili
✅ Permessi minimi (solo quelli necessari)
✅ Nessun dato sensibile nei log
✅ ProGuard/R8 abilitato per build Android produzione
✅ EAS Secrets per variabili di build
✅ npm audit clean
✅ app.config.js non contiene segreti runtime
```

---

## Riferimenti
- OWASP Mobile Top 10: https://owasp.org/www-project-mobile-top-10
- expo-secure-store: https://docs.expo.dev/versions/latest/sdk/securestore
- expo-local-authentication: https://docs.expo.dev/versions/latest/sdk/local-authentication
- EAS Secrets: https://docs.expo.dev/build-reference/variables
- Universal Links iOS: https://developer.apple.com/documentation/xcode/supporting-universal-links-in-your-app
