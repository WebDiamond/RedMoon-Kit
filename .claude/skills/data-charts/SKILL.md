---
name: data-charts
description: >
  Grafici e cruscotti nei progetti del kit, standard e su misura: scelta del tipo
  di grafico, preparazione dei dati nel backend, grafici web con Recharts,
  grafici custom in SVG puro (indicatori, mappe di calore, linee del tempo,
  diagrammi particolari), grafici nell'app mobile con react-native-svg,
  accessibilità, stati vuoti, prestazioni, esportazione e test. Usala per ogni
  funzione con grafici, statistiche, KPI, report o cruscotti.
---

# Grafici e cruscotti

Esempi verificati in `examples/` (tipi e test verdi con React 19, Recharts 3,
TypeScript 6): `chart-data.ts` (logica pura), `SalesChart.tsx` (grafico
standard), `GaugeChart.tsx` (grafico su misura), `chart-data.test.ts`.

## 0. Principi

1. **Il grafico risponde a una domanda** scritta nel ticket ("come vanno le
   vendite mese per mese?"). Se la domanda non è chiara, fermati con `blocked`.
2. **Dati → geometria → disegno**: la preparazione dei dati e i calcoli
   (scale, tacche, archi) sono **funzioni pure testate**; il componente disegna soltanto.
3. **I numeri li calcola il backend** quando riguardano molti documenti o dati
   che l'utente non può leggere per intero (§2). Il client non somma migliaia di righe.
4. **Ogni grafico ha un'alternativa testuale** (riassunto + tabella) e non
   affida il significato al solo colore.

## 1. Quale grafico

| Domanda | Grafico |
|---|---|
| Andamento nel tempo | linee (più serie: massimo 4-5) o aree |
| Confronto tra categorie | barre (orizzontali se le etichette sono lunghe) |
| Parti di un totale | barre impilate o al 100%; torta solo con 2-4 fette |
| Un valore rispetto a un obiettivo | indicatore (gauge), barra di avanzamento, KPI con variazione |
| Distribuzione | istogramma |
| Relazione tra due misure | dispersione |
| Intensità su due dimensioni (giorno × ora) | mappa di calore |
| Fasi con durata | linea del tempo / Gantt semplice |

Assi che partono da zero per le barre; unità sempre indicate; formati `it-IT`
(`Intl.NumberFormat`, date con `Intl.DateTimeFormat`).

## 2. Dati (backend)

- **Aggregazioni Firestore** per conteggi e somme semplici:
  `getCountFromServer`, `getAggregateFromServer` (`sum`, `average`) — una
  lettura fatturata ogni 1000 documenti contati, non una per documento.
- **Riepiloghi precalcolati** per i cruscotti usati spesso: documenti
  `stats/{periodo}` aggiornati da un trigger in transazione (o da una funzione
  pianificata), letti dal client con una sola lettura. Skill
  `firebase-functions-backend` §10.
- Endpoint dedicato (`GET /api/stats/vendite?da=…&a=…&gruppo=mese`) con input
  validato (Zod), intervallo massimo, **controllo dei permessi** (in un
  gestionale multi-azienda: sempre filtrato per `orgId`) e risposta già
  nella forma `[{ label, value }]`.
- Fusi orari: raggruppa per giorno/mese nel fuso dell'azienda (`Europe/Rome`), non in UTC.
- Mai restituire dati personali grezzi per disegnare un grafico: solo aggregati.

## 3. Grafici standard sul web: Recharts

`recharts` 3.x (versione fissa in `package.json`). Schema in `examples/SalesChart.tsx`:
- contenitore con altezza fissa + `ResponsiveContainer`;
- `isAnimationActive={false}` (test stabili, rispetto di "riduci movimento");
- colori da variabili CSS (`var(--chart-1)`…) definite nel tema chiaro e scuro;
- `Tooltip` e assi con i formattatori `it-IT`;
- componente caricato con `React.lazy` nelle pagine dove serve: la libreria
  non deve pesare sul primo caricamento.

## 4. Grafici su misura: SVG puro

Quando il grafico richiesto non esiste in Recharts (indicatore con soglie,
mappa di calore, linea del tempo, diagramma specifico del cliente), si disegna
in **SVG con React**, senza altre librerie. Schema in `examples/GaugeChart.tsx`:

1. una funzione pura trasforma i dati in coordinate (`arcPoint`, scale
   lineari, `niceMax`, `ticks` in `chart-data.ts`), con test;
2. il componente restituisce `<svg viewBox="…">` che si adatta alla larghezza;
3. `role="img"` e `aria-label` con il contenuto in parole; stato scritto anche
   come testo (non solo colore);
4. interazioni (evidenziare al passaggio, selezione) con stato React; ogni
   elemento interattivo è raggiungibile da tastiera (`tabIndex`, `onKeyDown`).

Per geometrie complesse (curve smussate, archi, scale temporali) sono ammesse
`d3-shape` e `d3-scale` (solo questi moduli, non l'intero `d3`); il DOM lo
gestisce sempre React, mai `d3.select`.

Mai `dangerouslySetInnerHTML` per inserire SVG; etichette e valori sono testo
React (escape automatico).

## 5. App mobile (Expo)

- Grafici con **`react-native-svg`** (`npx expo install react-native-svg`),
  riusando le stesse funzioni pure di `chart-data.ts`: stesso schema dei grafici
  su misura (`Svg`, `Path`, `Rect`, `Text`).
- `accessibilityLabel` con il riassunto; aree di tocco ≥ 44 pt; niente tooltip
  al passaggio: il dettaglio si apre al tocco.
- Librerie di grafici native solo se compatibili con l'SDK Expo in uso e senza
  codice nativo aggiuntivo: verificalo, altrimenti SVG.

## 6. Stati e prestazioni

- Sempre gestiti: caricamento (scheletro della stessa altezza), **nessun dato**
  ("Nessun dato nel periodo selezionato" + come ottenerne), errore con "Riprova".
- Serie lunghe: `downsample` a non più punti dei pixel disponibili; niente
  migliaia di nodi SVG (oltre ~2000 elementi usa `<canvas>` o riduci i dati).
- Filtri (periodo, categoria) nello stato dell'URL, così il grafico è condivisibile.
- Aggiornamenti in tempo reale solo se richiesti: `onSnapshot` sul documento di
  riepilogo, non sulla raccolta intera.

## 7. Esportazione

- **CSV** dei dati mostrati (separatore `;`, numeri con virgola decimale per
  Excel in italiano, BOM UTF-8); generato dal client dagli stessi dati del grafico.
- **Immagine**: SVG serializzato → PNG tramite `<canvas>`; **PDF** di un report:
  generato dal backend, mai con dati che l'utente non può vedere.

## 8. Test e revisione

- Vitest per le funzioni pure (aggregazione, scale, geometria, testo
  alternativo): casi normali, serie vuota, valori negativi o fuori scala.
- Testing Library: stato vuoto, presenza del riassunto accessibile e della tabella.
- revisore: backend che filtra per permessi/`orgId`, nessun calcolo pesante
  nel client, alternativa testuale presente, colori dal tema, nessuna libreria
  di grafici aggiuntiva non giustificata.

## 9. Giochi

Nei giochi Phaser le statistiche (punteggi, progressi) si disegnano nelle
scene con gli strumenti del motore (skill `phaser-game`); questa skill vale per
le pagine React intorno al gioco (classifiche, profilo).
