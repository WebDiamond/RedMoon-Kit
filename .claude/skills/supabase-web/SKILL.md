---
name: supabase-web
description: >
  Supabase nel frontend React + Vite del progetto (stack Express +
  Supabase): client unico, accesso con email e password, sessione e
  onAuthStateChange, rotte protette, chiamate all'API Express con il token
  dell'utente, upload con URL firmati, avvio senza configurazione. Usala per i
  task frontend quando lo stack del progetto è Express + Supabase.
---

# Supabase nel frontend web

> Controlla la versione corrente di `@supabase/supabase-js` prima di fissarla e
> segui la sua documentazione se una firma è cambiata.

## 1. Configurazione

Variabili (pubbliche per design): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
`VITE_API_URL`. La chiave service_role non entra mai nel frontend.

```ts
// src/lib/supabase.ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = Boolean(url && key);
export const supabase: SupabaseClient | null = configured ? createClient(url!, key!) : null;
```

Se `configured` è false l'app mostra la pagina "Configurazione mancante" invece
di andare in errore, e imposta comunque `window.__APP_READY__ = true` dopo il
primo render.

## 2. Sessione

- Un `AuthProvider` legge la sessione con `supabase.auth.getSession()` e resta
  in ascolto con `supabase.auth.onAuthStateChange`; ricordati di annullare
  l'iscrizione nello smontaggio.
- Accesso: `signInWithPassword({ email, password })`; uscita: `signOut()`;
  recupero password: `resetPasswordForEmail`.
- Nessuna registrazione libera se i requisiti dicono che gli utenti li crea un
  amministratore: in quel caso non esiste una pagina di iscrizione.
- Il ruolo dell'utente si chiede al backend (`GET /api/me`): serve solo a
  mostrare o nascondere voci di menu. Il controllo vero è nel backend.

## 3. Rotte protette

Componente di guardia che, finché la sessione è in caricamento, mostra un
indicatore; senza sessione reindirizza al login; con ruolo insufficiente mostra
"Non autorizzato".

## 4. Dati: sempre dall'API Express

```ts
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase!.auth.getSession();
  const res = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}`, ...init.headers },
  });
  if (res.status === 401) await supabase!.auth.signOut();
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Errore");
  return res.json() as Promise<T>;
}
```

- Niente query dirette alle tabelle dal browser: regole di business e
  autorizzazioni stanno in un posto solo, il backend.
- Stato del server con TanStack Query; liste paginate; moduli con React Hook
  Form + Zod; formati it-IT.

## 5. File

Upload e download con URL firmati chiesti al backend; nel client controlla
dimensione e tipo prima dell'invio (il backend ricontrolla).

## 6. Test

Vitest + Testing Library con un finto `supabase` (modulo simulato) e `fetch`
simulato: nessuna rete nei test.
