---
name: maps-geolocation
description: >
  Mappe e geolocalizzazione nel progetto con Google Maps in React:
  posizione dell'utente dal browser, mappe con marker evidenziati e
  raggruppati, finestre informative, percorso dalla posizione attuale alla
  destinazione con la classe Route (Routes API, non il vecchio
  DirectionsService), ricerca di indirizzi e luoghi, ricerche per vicinanza su
  Firestore con geohash, chiavi API, costi e privacy. Usala per qualsiasi task
  che riguarda mappe, posizione, indirizzi, distanze o percorsi.
---

# Mappe e geolocalizzazione

## 1. Librerie e configurazione

- **Frontend:** `@vis.gl/react-google-maps` (componenti React ufficiali per Google Maps).
- **Ricerca per vicinanza:** `geofire-common` (geohash) lato backend e frontend.
- Alternativa gratuita **solo per mappe semplici** (niente percorsi né ricerca
  luoghi): Leaflet + OpenStreetMap, da usare se i requisiti lo chiedono.

Variabili (in `.env.example`, valori forniti dall'umano):

```
VITE_GOOGLE_MAPS_API_KEY=   # chiave browser, limitata al dominio
VITE_GOOGLE_MAPS_MAP_ID=    # Map ID: obbligatorio per gli AdvancedMarker
```

### Avvio senza chiave (obbligatorio)
Senza `VITE_GOOGLE_MAPS_API_KEY` la pagina **non va in errore**: mostra un
riquadro "Mappa non configurata" al posto della mappa, e il resto dell'app
funziona. Il controllo nel browser del revisore gira senza chiave.

```tsx
const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
if (!key) return <div className="map-placeholder">Mappa non configurata</div>;
```

## 2. Posizione dell'utente (browser)

- Funziona solo in **HTTPS** (o `localhost`) e richiede il **permesso** dell'utente.
- Chiedila **solo quando serve** (clic su "Usa la mia posizione"), mai al
  caricamento della pagina.
- Gestisci sempre i tre errori: permesso negato, posizione non disponibile, tempo scaduto.

```ts
// src/features/maps/useCurrentPosition.ts
import { useCallback, useState } from "react";

export type Coords = { lat: number; lng: number; accuracy: number };
type State = { status: "idle" | "loading" | "ok" | "error"; coords?: Coords; error?: string };

const MESSAGES: Record<number, string> = {
  1: "Permesso di posizione negato. Puoi inserire l'indirizzo a mano.",
  2: "Posizione non disponibile.",
  3: "Tempo scaduto nel rilevare la posizione.",
};

export function useCurrentPosition() {
  const [state, setState] = useState<State>({ status: "idle" });
  const request = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setState({ status: "error", error: "Il browser non supporta la geolocalizzazione." });
      return;
    }
    setState({ status: "loading" });
    navigator.geolocation.getCurrentPosition(
      (p) => setState({ status: "ok", coords: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } }),
      (e) => setState({ status: "error", error: MESSAGES[e.code] ?? "Errore di posizione." }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }, []);
  return { ...state, request };
}
```

- Per seguire l'utente in movimento usa `watchPosition` e chiama
  `clearWatch` quando il componente si smonta.
- Prevedi **sempre** l'inserimento manuale dell'indirizzo come alternativa.

## 3. Mappa con marker evidenziati

```tsx
import { APIProvider, Map, AdvancedMarker, Pin, InfoWindow } from "@vis.gl/react-google-maps";

type Place = { id: string; name: string; lat: number; lng: number };

export function PlacesMap({ places, selectedId, onSelect }: {
  places: Place[]; selectedId?: string; onSelect: (id: string) => void;
}) {
  const selected = places.find((p) => p.id === selectedId);
  return (
    <APIProvider apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY} language="it" region="IT">
      <Map
        mapId={import.meta.env.VITE_GOOGLE_MAPS_MAP_ID}
        defaultCenter={{ lat: 41.9, lng: 12.5 }}
        defaultZoom={6}
        gestureHandling="greedy"
        style={{ width: "100%", height: 480 }}
      >
        {places.map((p) => (
          <AdvancedMarker key={p.id} position={p} onClick={() => onSelect(p.id)} title={p.name}>
            <Pin
              background={p.id === selectedId ? "#d32f2f" : "#1976d2"}
              borderColor="#ffffff"
              glyphColor="#ffffff"
              scale={p.id === selectedId ? 1.4 : 1}
            />
          </AdvancedMarker>
        ))}
        {selected && (
          <InfoWindow position={selected} onCloseClick={() => onSelect("")}>
            <strong>{selected.name}</strong>
          </InfoWindow>
        )}
      </Map>
    </APIProvider>
  );
}
```

Regole:
- Usa **AdvancedMarker** (richiede `mapId`), non il vecchio `Marker`.
- Il marker **selezionato** si distingue per colore **e** dimensione, non
  solo per colore (accessibilità); `title` sempre impostato.
- Molti punti (oltre ~100): raggruppali con `@googlemaps/markerclusterer`.
- Adatta la vista ai punti con `map.fitBounds(bounds)` (via `useMap()`).
- Non caricare migliaia di punti insieme: filtra per area visibile o per distanza (§6).

## 4. Percorso dalla posizione attuale alla destinazione

Usa la **classe `Route`** della libreria `routes` di Maps JavaScript
(`Route.computeRoutes`). **Non usare** `DirectionsService` e
`DirectionsRenderer`: sono la versione precedente, sostituita.

```tsx
import { useEffect, useState } from "react";
import { useMap, useMapsLibrary } from "@vis.gl/react-google-maps";

type Travel = "DRIVING" | "WALKING" | "BICYCLING" | "TRANSIT";

export function RouteLayer({ origin, destination, travelMode = "DRIVING", onInfo }: {
  origin: google.maps.LatLngLiteral;
  destination: google.maps.LatLngLiteral | string;   // coordinate o indirizzo
  travelMode?: Travel;
  onInfo?: (info: { km: number; minutes: number } | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!map || !routesLib) return;
    let polylines: google.maps.Polyline[] = [];
    let cancelled = false;

    (async () => {
      try {
        const { routes } = await routesLib.Route.computeRoutes({
          origin,
          destination,
          travelMode,
          // Maschera dei campi OBBLIGATORIA: chiedi solo ciò che usi
          fields: ["path", "distanceMeters", "durationMillis", "viewport"],
        });
        if (cancelled) return;
        const route = routes?.[0];
        if (!route) {
          setError("Nessun percorso trovato.");
          onInfo?.(null);
          return;
        }
        polylines = route.createPolylines();
        polylines.forEach((p) => p.setMap(map));
        if (route.viewport) map.fitBounds(route.viewport);
        onInfo?.({
          km: Math.round((route.distanceMeters ?? 0) / 100) / 10,
          minutes: Math.round((route.durationMillis ?? 0) / 60_000),
        });
        setError(null);
      } catch {
        if (!cancelled) setError("Impossibile calcolare il percorso.");
      }
    })();

    return () => {
      cancelled = true;
      polylines.forEach((p) => p.setMap(null)); // pulizia a ogni cambio
    };
  }, [map, routesLib, origin.lat, origin.lng, JSON.stringify(destination), travelMode]);

  return error ? <p role="alert">{error}</p> : null;
}
```

Regole:
- La maschera `fields` è **obbligatoria**: chiedi solo i campi usati, perché
  ogni campo in più aumenta latenza e costo. Niente `['*']` in produzione.
- I nomi esatti di modalità e campi vanno verificati nella reference della
  classe `Route` se la libreria segnala errori di tipo.
- Ricalcola il percorso solo quando cambiano partenza, arrivo o modalità, non a
  ogni aggiornamento GPS: aspetta uno spostamento di almeno ~50 m o 30 secondi.
- Mostra distanza e durata in formato italiano ("12,4 km · 18 min").
- Per calcoli **lato server** (es. tempi di consegna, matrici di distanze) usa
  la Routes API REST dal backend con una chiave server separata (§7).
- **Navigazione passo-passo:** non la si ricostruisce. Si apre Google Maps con un link:
  `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>&travelmode=driving`

## 5. Ricerca di indirizzi e luoghi

- Completamento degli indirizzi con il widget **Place Autocomplete** di Places
  (libreria `places`), limitato all'Italia se i requisiti non dicono altro.
- Da indirizzo a coordinate (geocoding) quando si **salva** un indirizzo: fallo
  **una volta** nel backend e salva le coordinate, non a ogni visualizzazione.
- Salva sempre sia l'indirizzo leggibile sia `lat`/`lng`.

## 6. Ricerche per vicinanza su Firestore (geohash)

Firestore non ha query geografiche native: si usa il geohash.

```ts
// Salvataggio (backend, quando cambia la posizione)
import { geohashForLocation } from "geofire-common";
await ref.set({ ...data, lat, lng, geohash: geohashForLocation([lat, lng]) }, { merge: true });
```

```ts
// Ricerca "entro N km"
import { geohashQueryBounds, distanceBetween } from "geofire-common";

export async function nearby(col: CollectionReference, center: [number, number], radiusKm: number) {
  const bounds = geohashQueryBounds(center, radiusKm * 1000);
  const snaps = await Promise.all(
    bounds.map(([start, end]) => getDocs(query(col, orderBy("geohash"), startAt(start), endAt(end), limit(200)))),
  );
  return snaps
    .flatMap((s) => s.docs)
    .map((d) => ({ id: d.id, ...(d.data() as { lat: number; lng: number }) }))
    .filter((p) => distanceBetween([p.lat, p.lng], center) <= radiusKm) // scarta i falsi positivi
    .sort((a, b) => distanceBetween([a.lat, a.lng], center) - distanceBetween([b.lat, b.lng], center));
}
```

- Serve un indice su `geohash` (in `firestore.indexes.json` se combinato con altri filtri).
- La funzione di distanza va coperta da test con coordinate note.

## 7. Chiavi, costi e sicurezza

- **Due chiavi separate:**
  - *browser* (`VITE_GOOGLE_MAPS_API_KEY`): limitata per **referrer HTTP** ai
    domini dell'app e alle sole API usate (Maps JavaScript, Places, Routes);
  - *server*: in Secret Manager (`defineSecret`), limitata alle API usate dal backend.
- La chiave browser è pubblica per natura: **i limiti di dominio e di API sono
  la protezione**, non il segreto. Annota nel risultato che vanno impostati.
- **Costi:** ogni caricamento di mappa, ricerca di luogo e calcolo di percorso
  ha un prezzo. Regole: niente percorsi ricalcolati di continuo, debounce di
  300 ms sull'autocompletamento, geocoding solo al salvataggio, maschere di
  campo minime. Ricorda all'umano di impostare **quote e avvisi di spesa** nella
  console Google Cloud.

### 7.1 La posizione del client non è una prova

La posizione arriva dal browser e **si falsifica facilmente** (strumenti per
sviluppatori, estensioni, app di "fake GPS"). Quindi:

- Mai usare la posizione inviata dal client per **decisioni con valore**
  (check-in che danno premi, consegna confermata, prezzi per zona, accesso a
  contenuti) senza un controllo sul server.
- Controlli minimi sul server quando serve: coordinate valide (lat −90…90,
  lng −180…180, non `0,0`), `accuracy` sotto una soglia, **velocità plausibile**
  rispetto all'ultima posizione salvata (es. > 300 km/h → rifiuta), limiti di
  frequenza per utente.
- Dove la prova conta davvero (es. consegna), affiancala a qualcosa che il
  client non può inventare: codice di conferma mostrato al destinatario, foto,
  firma.
- **Non esporre posizioni esatte di altri utenti:** nelle ricerche per vicinanza
  restituisci distanze arrotondate o posizioni approssimate (es. geohash a 6
  caratteri, ~1 km) salvo che i requisiti lo chiedano; altrimenti si può
  triangolare la posizione di una persona.
- Le regole Firestore impediscono di scrivere la posizione di un altro utente
  e di leggere la cronologia delle posizioni altrui.

## 8. Privacy (GDPR)

- La posizione è un **dato personale**: chiedila solo per lo scopo dichiarato e
  spiega all'utente a cosa serve.
- **Non salvare** la posizione dell'utente se serve solo per un calcolo del
  momento (es. il percorso). Se va salvata, conserva la precisione minima
  necessaria (es. 3 decimali ≈ 100 m per "vicino a te") e per il tempo necessario.
- Agli altri utenti mostra **posizioni approssimate** (es. quartiere o città),
  mai l'indirizzo esatto, salvo che i requisiti lo prevedano (es. dopo
  l'acquisto, l'indirizzo di ritiro solo all'acquirente).
- Il tracciamento continuo (`watchPosition`) solo con app aperta e indicatore visibile.

## 9. Test

- **Unitari (Vitest):** formattazione di distanza e durata, filtro per raggio
  e ordinamento per distanza, gestione dei tre errori di geolocalizzazione (con
  `navigator.geolocation` simulato), pagina senza chiave che mostra il segnaposto.
- **Niente chiamate reali a Google nei test:** simula `useMapsLibrary` e `Route.computeRoutes`.
