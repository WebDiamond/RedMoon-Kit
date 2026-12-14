---
name: supabase-mobile
description: >
  Supabase nell'app Expo del progetto (stack Express + Supabase): client
  con sessione salvata in modo sicuro, aggiornamento del token legato allo stato
  dell'app, accesso con email e password, chiamate all'API Express con il token
  dell'utente, avvio senza configurazione. Usala per i task mobile quando lo
  stack del progetto è Express + Supabase.
---

# Supabase nell'app Expo

> Controlla la versione corrente di `@supabase/supabase-js` e installa i
> pacchetti nativi con `npx expo install` (versioni compatibili con l'SDK).

## 1. Configurazione

Variabili (finiscono nel pacchetto, quindi solo valori pubblici):
`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL`.
Mai la chiave service_role nell'app.

## 2. Client e salvataggio della sessione

`expo-secure-store` ha un limite di dimensione per valore, e la sessione
Supabase può superarlo. Schema da seguire: una chiave AES casuale custodita in
SecureStore, la sessione cifrata salvata in AsyncStorage.

```ts
import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { secureSessionStorage } from "./secureSessionStorage"; // getItem/setItem/removeItem

export const supabase = createClient(url, anonKey, {
  auth: { storage: secureSessionStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
```

- `detectSessionInUrl: false`: in un'app non c'è una barra degli indirizzi.
- Senza configurazione l'app mostra "Configurazione mancante" e non va in errore.

## 3. Accesso

- `signInWithPassword`, `signOut`, recupero password via email.
- Se i requisiti non prevedono registrazione libera, niente schermata di
  iscrizione. Resta obbligatoria (regole degli store) la possibilità di
  eliminare il proprio account dall'app: chiama una rotta del backend che lo fa.
- Navigazione protetta con Expo Router: gruppo `(auth)` e gruppo `(app)` con
  reindirizzamento in base alla sessione.

## 4. Dati

Stessa funzione `api()` del web: `fetch` verso `EXPO_PUBLIC_API_URL` con
`Authorization: Bearer <access_token>`; 401 → uscita. Nessuna query diretta alle
tabelle dall'app.

Sul telefono `localhost` è il telefono stesso: nell'anteprima locale
`EXPO_PUBLIC_API_URL` punta all'indirizzo del PC in rete (lo imposti nel file .env dell'app).

## 5. Test

jest-expo + Testing Library, con `supabase` e `fetch` simulati; nessuna rete.
