---
name: expo-mobile
description: >
  Use this skill whenever the user wants to build, configure, or debug a mobile
  application using Expo or Expo CLI. Triggers include any mention of "Expo",
  "expo-cli", "React Native with Expo", "EAS Build", "Expo Router", "managed
  workflow", "bare workflow", "app.json", "app.config.js", "expo install",
  "expo start", or requests to scaffold/run/deploy a mobile app with Expo.
  Also triggers for: setting up navigation in Expo, handling permissions on
  mobile, configuring splash screens or app icons, using Expo SDK modules
  (Camera, Location, Notifications, etc.), and publishing/building APK or IPA
  via EAS. Always use this skill when Expo is involved — even if the user
  just mentions "mobile app" in a React Native context without specifying Expo,
  default to this skill as Expo is the recommended starting point.
---

# Expo Mobile Development Skill

Guida completa per creare, configurare e distribuire app mobile con **Expo**
(managed & bare workflow) e **EAS (Expo Application Services)**.

## 0. Regole del kit redmoon (prevalgono sul resto della skill)

- **Progetto in `app/mobile/`**, competenza `mobile`. TypeScript, **Expo Router**,
  **Expo SDK 58** (React Native 0.88): crea il progetto con
  `npx create-expo-app@latest app/mobile --template default@sdk-58` se non esiste.
- **Configurazione in `app.config.ts`** (non `app.json`), tipizzata con
  `ExpoConfig`: riferimento in `mobile-store-compliance/examples/app.config.ts`.
  Varianti `preview`/produzione con `APP_VARIANT`.
- Pacchetti nativi **solo** con `npx expo install` (versioni allineate all'SDK);
  niente moduli che richiedono codice nativo senza config plugin.
- Script obbligatori in `package.json`: `lint` (`expo lint`), `test`
  (`jest` con preset `jest-expo` e Testing Library), `typecheck` (`tsc --noEmit`).
- **Le build e gli invii agli store li fa la fase di rilascio** (EAS nel cloud):
  il subagente mobile non esegue mai `eas build`, `eas submit`, `eas update`,
  `eas login`. Il §7 qui sotto vale come riferimento, non come istruzione.
- **Rilasci sugli store:** quando un ticket prepara una versione da pubblicare,
  alza `version` in `app.config.ts` (mai riusare una versione già uscita) e
  aggiorna `store/novita.json` con le novità in parole semplici per gli utenti
  (`{"default": "...", "it": "...", "it-IT": "..."}`, massimo 500 caratteri).
- `eas.json` di riferimento: `mobile-store-compliance/examples/eas.json`
  (numeri di build gestiti da EAS, invio al test interno di Play e a TestFlight).
- Le variabili `.env` con prefisso `EXPO_PUBLIC_` finiscono nell'app: solo
  valori pubblici (skill `security-expo-mobile`).
- Ogni schermata rispetta la skill **`mobile-store-compliance`** (eliminazione
  account, permessi nel contesto, safe area, edge-to-edge, accessibilità).
- Il revisore verifica `npx expo config --type public` e
  `npx expo export` per iOS e Android: devono riuscire.

---

## 1. Scaffolding del progetto

### Nuovo progetto con Expo CLI (npx, raccomandato)
```bash
# Template blank (JavaScript)
npx create-expo-app MyApp

# Template blank TypeScript
npx create-expo-app MyApp --template blank-typescript

# Template con Expo Router (navigazione file-based)
npx create-expo-app MyApp --template tabs
```

### Struttura directory tipica (managed workflow)
```
MyApp/
├── app/                  # Se si usa Expo Router (file-based routing)
│   ├── _layout.tsx
│   ├── index.tsx
│   └── (tabs)/
├── assets/               # Immagini, font, icone
├── components/
├── constants/
├── hooks/
├── app.json              # Configurazione statica dell'app
├── app.config.js         # Configurazione dinamica (opzionale, sovrascrive app.json)
├── babel.config.js
└── package.json
```

---

## 2. Configurazione `app.json` / `app.config.js`

```json
{
  "expo": {
    "name": "MyApp",
    "slug": "my-app",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "automatic",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#ffffff"
    },
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "com.yourname.myapp"
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#ffffff"
      },
      "package": "com.yourname.myapp"
    },
    "web": {
      "favicon": "./assets/favicon.png"
    },
    "plugins": [],
    "extra": {
      "eas": {
        "projectId": "YOUR_EAS_PROJECT_ID"
      }
    }
  }
}
```

> **Tip:** Usa `app.config.js` (invece di `app.json`) quando hai bisogno di
> variabili d'ambiente (`process.env`) o logica condizionale.

```js
// app.config.js
export default {
  expo: {
    name: process.env.APP_NAME ?? "MyApp",
    // ...resto della config
  },
};
```

---

## 3. Installare dipendenze Expo-compatibili

Usa sempre `npx expo install` (non `npm install`) per i pacchetti SDK Expo —
sceglie automaticamente la versione compatibile con la tua versione di Expo:

```bash
npx expo install expo-camera
npx expo install expo-location expo-notifications
npx expo install react-native-maps
npx expo install @react-navigation/native @react-navigation/stack
```

---

## 4. Expo Router (navigazione file-based — raccomandato)

Expo Router usa la struttura della cartella `app/` per definire le route,
simile a Next.js.

```
app/
├── _layout.tsx          # Root layout (Provider globali, fonts, ecc.)
├── index.tsx            # Route "/"
├── (tabs)/
│   ├── _layout.tsx      # Tab navigator
│   ├── home.tsx         # "/home"
│   └── profile.tsx      # "/profile"
└── modal.tsx            # Route modale
```

```tsx
// app/_layout.tsx
import { Stack } from "expo-router";

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "Home" }} />
      <Stack.Screen name="modal" options={{ presentation: "modal" }} />
    </Stack>
  );
}

// Navigazione programmatica
import { router } from "expo-router";
router.push("/profile");
router.replace("/home");
router.back();
```

---

## 5. Moduli SDK Expo comuni

### Camera
```tsx
import { CameraView, useCameraPermissions } from "expo-camera";

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission?.granted) {
    return <Button title="Consenti fotocamera" onPress={requestPermission} />;
  }
  return <CameraView style={{ flex: 1 }} facing="back" />;
}
```

### Location
```tsx
import * as Location from "expo-location";

const { status } = await Location.requestForegroundPermissionsAsync();
if (status === "granted") {
  const loc = await Location.getCurrentPositionAsync({});
  console.log(loc.coords.latitude, loc.coords.longitude);
}
```

### Notifications (Push)
```tsx
import * as Notifications from "expo-notifications";

const { status } = await Notifications.requestPermissionsAsync();
const token = await Notifications.getExpoPushTokenAsync({
  projectId: "YOUR_EAS_PROJECT_ID",
});
```

### SecureStore (storage sicuro)
```tsx
import * as SecureStore from "expo-secure-store";
await SecureStore.setItemAsync("token", "abc123");
const token = await SecureStore.getItemAsync("token");
```

---

## 6. Gestione variabili d'ambiente

```bash
# .env (con expo-constants e dotenv)
EXPO_PUBLIC_API_URL=https://api.example.com
```

```tsx
import Constants from "expo-constants";
// Variabili prefissate con EXPO_PUBLIC_ sono esposte al client
const apiUrl = process.env.EXPO_PUBLIC_API_URL;
```

> **Nota:** Le variabili **NON** prefissate con `EXPO_PUBLIC_` sono disponibili
> solo in `app.config.js` (server-side) e non nel bundle.

---

## 7. EAS Build — build nativa (APK / IPA)

```bash
# 1. Installa EAS CLI
npm install -g eas-cli

# 2. Login e configurazione progetto
eas login
eas build:configure   # genera eas.json

# 3. Build per Android (APK per test interno)
eas build --platform android --profile preview

# 4. Build per iOS (richiede Apple Developer account)
eas build --platform ios --profile production

# 5. Submit agli store
eas submit --platform android
eas submit --platform ios
```

### `eas.json` esempio
```json
{
  "cli": { "version": ">= 5.0.0" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "android": { "buildType": "apk" },
      "distribution": "internal"
    },
    "production": {}
  },
  "submit": {
    "production": {}
  }
}
```

---

## 8. Expo Dev Client (workflow bare / custom native)

Quando hai bisogno di moduli nativi non disponibili nel managed workflow:

```bash
npx expo install expo-dev-client
eas build --profile development --platform android
# Installa l'APK sul device, poi usa "expo start --dev-client"
npx expo start --dev-client
```

---

## 9. Pattern comuni e best practice

### Fonts custom
```tsx
import { useFonts } from "expo-font";
import { SplashScreen } from "expo-router";

SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [loaded] = useFonts({ Inter: require("../assets/fonts/Inter.ttf") });
  useEffect(() => { if (loaded) SplashScreen.hideAsync(); }, [loaded]);
  if (!loaded) return null;
  return <Slot />;
}
```

### Safe Area
```tsx
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
// Wrappa il root layout in SafeAreaProvider
```

### Gestione errori globale
```tsx
import * as Sentry from "@sentry/react-native";
Sentry.init({ dsn: "YOUR_DSN" });
```

---

## 10. Debug e troubleshooting

| Problema | Soluzione |
|---|---|
| Metro bundler bloccato | `npx expo start --clear` |
| Dipendenze incompatibili | `npx expo install --fix` |
| Build EAS fallita | Controlla i log su `expo.dev/builds` |
| Errore "Unable to resolve module" | Cancella `node_modules` e reinstalla |
| Hot reload non funziona | Riavvia Metro, premi `r` nel terminale |

---

## Riferimenti
- Documentazione ufficiale Expo: https://docs.expo.dev
- EAS Build: https://docs.expo.dev/build/introduction
- Expo Router: https://expo.github.io/router/docs
- SDK API Reference: https://docs.expo.dev/versions/latest
