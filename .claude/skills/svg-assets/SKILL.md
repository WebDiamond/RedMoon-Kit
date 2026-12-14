---
name: svg-assets
description: >
  Grafica del progetto: grafica 2D e isometrica semplice disegnata
  con il codice (SVG generati da TypeScript), esportata in PNG e sprite sheet
  per Phaser, più icone SVG per i gestionali. Copre struttura di assets-src/,
  stile e palette, proiezione isometrica 2:1, icone, sprite sheet, manifest,
  anteprima, sicurezza degli SVG, controlli del revisore e uso degli asset
  nel frontend. Usala per ogni ticket di competenza assets e quando un ticket
  frontend usa asset generati.
---

# Asset 2D e isometrici disegnati dal codice

## 0. Principi

1. **Grafica semplice e coerente**, non illustrazione artistica: forme
   geometriche, colori piatti con ombre fisse, contorni uniformi. Va bene per
   gestionali (icone, illustrazioni di pagine vuote, mappe isometriche di
   magazzino) e per giochi con esigenze grafiche contenute.
2. **Tutto dal codice:** ogni asset è una funzione TypeScript che restituisce un
   SVG. Niente modelli 3D, niente immagini scaricate, niente generatori di
   immagini esterni.
3. **Solo forme originali:** mai loghi, marchi, personaggi o icone riconoscibili
   di altri prodotti. Se il ticket li chiede, fermati con `blocked`.
4. **Riproducibile:** la build non usa date né valori casuali; il revisore
   la riesegue e i file devono risultare identici a quelli committati.

## 1. Struttura

```
assets-src/                     ← competenza assets
├── package.json                ← script build, lint, test; dipendenza sharp (versione fissa)
├── style.json                  ← palette, dimensioni icone, tile, ombre: unica fonte dello stile
├── src/
│   ├── lib/  color.ts  svg.ts  iso.ts  pack.ts  safety.ts
│   ├── catalog/  types.ts  icons.ts  iso.ts  (un file per famiglia di asset)
│   ├── build.ts                ← genera tutto
│   └── lint.ts                 ← controlli di nomi, palette e sicurezza
├── test/                       ← test della matematica, del packing, della sicurezza
└── .preview/                   ← anteprima (ignorata da git, non pubblicata)

app/frontend/public/assets/generated/   ← risultato, committato (anche questo è perimetro assets)
├── icons/<nome>.svg            ← icone vettoriali
├── <atlante>.png + <atlante>.json      ← sprite sheet in formato JSON Hash (Phaser)
└── manifest.json               ← elenco di tutto, con hash e ancore
```

Un progetto completo e funzionante è in `examples/assets-src/` di questa
skill: **se `assets-src/` non esiste, parti copiandolo** e adattando catalogo e
palette al ticket. TypeScript gira direttamente con Node 22.18+ (rimozione dei
tipi): niente compilazione; usa solo sintassi "cancellabile" (no `enum`, no
`namespace`, no proprietà nei parametri del costruttore) e import con
estensione `.ts`.

## 2. Stile (`style.json`)

- **Palette** con nomi di significato (`primary`, `danger`, `wood`, `grass`):
  gli asset usano i nomi, mai valori esadecimali sparsi. Nei progetti `custom`
  i colori del cliente vengono da `docs/requisiti.md`.
- **Icone:** 24×24, tratto 2 px, estremità e giunzioni arrotondate, un colore.
- **Isometria:** tile 64×32 (2:1), contorno 1 px di colore `ink`.
- **Ombre fisse:** sopra 100%, faccia sinistra 82%, faccia destra 66% (luce da
  sinistra in alto). Cambiarle cambia tutti gli asset: è voluto.

Se un ticket richiede un nuovo colore, aggiungilo alla palette con un nome.

## 3. Isometria

Proiezione 2:1, la stessa della skill `phaser-game`:

```ts
// gx, gy in tile; gz in altezze di tile (1 = tileHeight px)
screenX = (gx - gy) * tileWidth / 2
screenY = (gx + gy) * tileHeight / 2 - gz * tileHeight
```

- `tileDiamond(color)` disegna una tile a terra; `prism(gx, gy, w, d, h, color)`
  un parallelepipedo con le tre facce visibili (casse, scaffali, edifici,
  banconi). Oggetti più complessi = più prismi, disegnati **dal fondo verso
  il davanti** (prima `gx + gy` minore).
- **Ancora:** tile `{x: 0.5, y: 0.5}`; oggetti `{x: 0.5, y: 1}` (punto che tocca
  terra). L'ancora va nel manifest e il frontend la usa con `setOrigin`.
- **Direzioni:** se il ticket chiede 4 o 8 direzioni, genera un frame per
  direzione con suffisso `-n`, `-ne`, `-e`, … (per un prisma basta scambiare
  `w` e `d`).
- **Animazioni semplici:** frame con suffisso `-0`, `-1`, … (es. lampeggio,
  rimbalzo di 2 px, rotazione di un elemento). Niente animazioni complesse di
  personaggi: personaggi "a pedina" (cilindro o prisma + testa).

## 4. Icone per i gestionali

- Una funzione per icona in `catalog/icons.ts`, con nome `icon-<oggetto>`.
- Solo `path`, `circle`, `rect`, `line`, `polyline`, `polygon`, `g`.
  **Niente `<text>`**: il testo dipende dai font installati e cambia tra
  macchine. Le etichette le scrive il frontend.
- Restano SVG: nel frontend `<img src="/assets/generated/icons/icon-box.svg" alt="" aria-hidden="true">`
  accanto a un testo, oppure con `alt` descrittivo se l'icona è da sola.
- Illustrazioni per pagine vuote ed errori: stesse regole, dimensione 240×160,
  composte da forme della palette (es. scatola isometrica aperta per "nessun
  ordine").

## 5. Build: PNG, sprite sheet, manifest, anteprima

`npm run build`:
1. controlla nomi (kebab-case, unici) e sicurezza di ogni SVG;
2. svuota e rigenera `public/assets/generated/`;
3. scrive le icone in SVG;
4. rasterizza gli sprite con `sharp` (`limitInputPixels` impostato) e li
   impacchetta per atlante (`packShelves`, padding 2 px, larghezza massima 1024);
5. scrive `<atlante>.png`, `<atlante>.json` (formato **JSON Hash**) e `manifest.json`;
6. crea `.preview/preview.png` (tutti gli asset su scacchiera, a 2×) e
   `.preview/preview.txt` (nomi in ordine).

Dopo la build **guarda l'anteprima con Read** e correggi: forme illeggibili,
colori fuori palette, oggetti tagliati, proporzioni sbagliate tra oggetti.

Limiti (controllati dal revisore): ogni file ≤ 1 MB, PNG con lato ≤ 4096
px, solo `.svg`, `.png`, `.json` in `generated/`. Se un atlante cresce troppo,
dividilo per scena o famiglia (`iso-terrain`, `iso-props`).

## 6. Sicurezza degli SVG

Gli SVG sono serviti dal dominio dell'app: un SVG con script è un XSS. Vietati
(blocco nel lint e nel revisore):
`<script>`, attributi `on*`, `<foreignObject>`, `<iframe|embed|object|image>`,
`<!DOCTYPE`/`<!ENTITY`, `href` o `url()` diversi da `#id`, `javascript:`,
`@import`. Gli attributi passano da `el()`, che fa l'escape dei valori.

## 7. Uso nel frontend (subagente frontend, non Assets)

```ts
// Phaser
this.load.atlas("iso", "/assets/generated/iso.png", "/assets/generated/iso.json");
const manifest = this.cache.json.get("assets-manifest"); // caricato con this.load.json
const crate = this.add.image(x, y, "iso", "crate");
const { x: ax, y: ay } = manifest.atlases.iso.frames.crate.anchor;
crate.setOrigin(ax, ay);
```

```tsx
// React
<img src="/assets/generated/icons/icon-truck.svg" width={24} height={24} alt="" aria-hidden="true" />
```

Il frontend **non modifica** `generated/`: se manca un asset usa un
segnaposto e lo segnala; il Pianificatore crea la Story assets.

## 8. Commit e controlli del revisore

- Committa **insieme** sorgenti e risultato (`assets-src/` +
  `public/assets/generated/`), mai `.preview/` o `node_modules/`.
- Prima del commit: `npm run lint && npm test && npm run build`, poi
  `git status`: non deve restare nulla di modificato in `generated/`.
- Il revisore: perimetro, `npm ci`/lint/test/build nella sandbox,
  **rigenerazione e confronto** con quanto committato, sicurezza SVG,
  dimensioni, manifest, poi revisione dell'anteprima da parte del modello.
- Nel risultato (`summary`) elenca gli asset creati o modificati con nome,
  dimensione e ancora, così il subagente frontend sa come usarli.
