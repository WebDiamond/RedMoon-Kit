// app/mobile/app.config.ts — configurazione pubblica (tutto ciò che c'è qui finisce nell'app: niente segreti)
import type { ExpoConfig } from "expo/config";

const IS_PROD = process.env.APP_VARIANT !== "preview";

const config: ExpoConfig = {
  name: IS_PROD ? "Gestionale" : "Gestionale (prova)",
  slug: "gestionale",
  scheme: "gestionale",
  version: "1.0.0", // versione visibile; i numeri di build li incrementa EAS (appVersionSource: remote)
  orientation: "portrait",
  userInterfaceStyle: "automatic", // tema chiaro e scuro
  icon: "./assets/icon.png",
  runtimeVersion: { policy: "fingerprint" }, // aggiornamenti OTA solo su binari compatibili
  updates: { url: "https://u.expo.dev/00000000-0000-0000-0000-000000000000" },
  ios: {
    bundleIdentifier: IS_PROD ? "it.azienda.gestionale" : "it.azienda.gestionale.preview",
    supportsTablet: true, // se true, l'interfaccia DEVE funzionare bene su iPad (Apple la prova)
    usesAppleSignIn: true, // obbligatorio se c'è un login Google/Facebook (linea guida 4.8)
    infoPlist: {
      // Spiegazioni concrete: Apple rifiuta testi generici come "serve la fotocamera"
      NSCameraUsageDescription: "Per fotografare fatture e documenti di trasporto da registrare.",
      NSPhotoLibraryUsageDescription: "Per scegliere dalla galleria la foto di un documento da registrare.",
      NSLocationWhenInUseUsageDescription: "Per mostrare i magazzini più vicini e il percorso per raggiungerli.",
      ITSAppUsesNonExemptEncryption: false, // solo HTTPS standard: niente documentazione sull'export della crittografia
    },
  },
  android: {
    package: IS_PROD ? "it.azienda.gestionale" : "it.azienda.gestionale.preview",
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#ffffff" },
    // Solo i permessi usati; quelli dei moduli Expo si aggiungono da soli, gli altri si bloccano
    permissions: ["android.permission.CAMERA", "android.permission.ACCESS_FINE_LOCATION"],
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-apple-authentication",
    ["expo-camera", { cameraPermission: "Per fotografare fatture e documenti di trasporto da registrare." }],
    ["expo-notifications", { color: "#2f6fdb" }],
  ],
  extra: {
    // Solo valori pubblici (le chiavi web di Firebase sono pubbliche per design)
    privacyPolicyUrl: "https://azienda.it/privacy",
    accountDeletionUrl: "https://azienda.it/elimina-account",
    eas: { projectId: "00000000-0000-0000-0000-000000000000" },
  },
};

export default config;
