---
name: phaser-game
description: Sviluppare giochi web 2D e 2.5D isometrici con Phaser 4, TypeScript e Vite in app/frontend, giocabili nel browser e su Steam tramite l'involucro Electron - fonti ufficiali dell'API di Phaser 4, scene, ciclo di gioco, asset dal manifesto Blender, animazioni, matematica isometrica e mappe Tiled, input con tastiera, mouse e controller, salvataggi e classifiche su Firebase con anti-cheat, prestazioni, test. Usala per ogni Story di competenza gioco.
---

# Giochi web con Phaser 4 (2D e isometrico)

## 1. Fonti dell'API: prima di scrivere codice

Phaser 4 ha cambiato parti dell'API di Phaser 3 (renderer, filtri al posto di
FX e maschere, tinte, alcuni oggetti rimossi). Non andare a memoria: il
pacchetto installato contiene le skill ufficiali di Phaser, allineate alla
versione in uso. Leggi quella dell'argomento:

```
app/frontend/node_modules/phaser/skills/<argomento>/SKILL.md
```

Argomenti principali: `game-setup-and-config`, `scenes`, `loading-assets`,
`sprites-and-images`, `animations`, `input-keyboard-mouse-touch`,
`physics-arcade`, `tilemaps`, `cameras`, `tweens`, `time-and-timers`,
`audio-and-sound`, `text-and-bitmaptext`, `particles`, `filters-and-postfx`,
`scale-and-responsive`, `groups-and-containers`, `v4-new-features`,
`v3-to-v4-migration` (elenca la cartella per gli altri). Un esempio trovato in
rete scritto per Phaser 3 va confrontato con `v3-to-v4-migration`.

## 2. Stack e struttura

- **Phaser 4** + **TypeScript** + **Vite**, in `app/frontend`.
- La **logica** di gioco sta in moduli TypeScript puri, senza Phaser, così si
  può testare. Le **scene** si occupano solo di disegno e input.

```
app/frontend/
├── index.html
├── public/assets/
│   ├── blender/              # prodotti dalla competenza asset (skill blender-assets-2d)
│   │   └── assets.json       #   manifesto: l'unico modo di conoscere gli asset Blender
│   ├── generated/            # sprite SVG generati (skill svg-assets), se usati
│   └── placeholders/         # unici asset che lo sviluppatore del gioco può creare
└── src/
    ├── main.ts               # crea Phaser.Game
    ├── game/
    │   ├── config.ts         # Phaser.Types.Core.GameConfig
    │   ├── scenes/           # Boot, Preload, Menu, Game, UI, Pause…
    │   ├── entities/         # classi che estendono Phaser.GameObjects.*
    │   ├── logic/            # PURO: regole, stato, collisioni, punteggi
    │   ├── iso/              # PURO: matematica isometrica
    │   └── assets.ts         # lettura del manifesto (§4)
    ├── services/             # salvataggi, accesso, classifiche (Firebase), piattaforma (§8)
    └── texts/it.ts           # tutte le scritte del gioco
```

Fondazione: `npm create vite@latest app/frontend -- --template vanilla-ts
--no-interactive`, poi `npm i phaser firebase` e `npm i -D vitest sharp
@playwright/test eslint typescript-eslint`; script `dev`, `build`, `lint`,
`test`, `typecheck`. In `vite.config.ts` metti `base: './'`: l'involucro Steam
serve il gioco da `app://game/`, non dalla radice di un sito.

## 3. Configurazione di base

```ts
// src/game/config.ts
export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#1d1f27",
  pixelArt: true,                       // come assets-src/STILE.md
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 640, height: 360 },
  physics: { default: "arcade", arcade: { debug: false } },
  input: { gamepad: true },
  scene: [BootScene, PreloadScene, MenuScene, GameScene, UIScene],
};
```

Verifica i nomi delle opzioni in `game-setup-and-config` e
`scale-and-responsive`. Risoluzione logica bassa e scala FIT: il gioco è
uguale su ogni schermo; con `pixelArt` scegli una base che si moltiplichi per
numeri interi (640×360 → 1280×720 → 1920×1080; su Steam Deck 1280×800 con
bande).

### Segnale di prontezza (obbligatorio)

Il controllo automatico del revisore aspetta questo segnale. Nella `create()`
della prima scena giocabile:

```ts
(window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ = true;
```

Il gioco deve arrivare a quel punto **anche senza configurazione Firebase**
e **senza Steam**: in quel caso salvataggi in cloud e funzioni Steam sono
disattivati con un avviso, senza errori. In sviluppo
(`import.meta.env.DEV`) esponi `window.__GAME__ = game` per i test end-to-end.

## 4. Asset

- **Asset Blender** (competenza `asset`, subagente `artista-2d`): si
  caricano solo dal manifesto `assets/blender/assets.json`, per chiave. Nessun
  percorso di immagine scritto a mano.

```ts
// src/game/assets.ts
export type AssetEntry = {
  chiave: string; tipo: "immagine" | "atlante" | "griglia"; file: string;
  atlante?: string; fotogramma?: [number, number]; pixelArt?: boolean;
  animazioni?: Record<string, { fotogrammi: number; fps: number; ripeti: number }>;
};
const BASE = "assets/blender/";

export function loadBlenderAssets(scene: Phaser.Scene, entries: AssetEntry[]) {
  for (const a of entries) {
    const file = BASE + a.file;
    if (a.tipo === "immagine") scene.load.image(a.chiave, file);
    else if (a.tipo === "griglia") scene.load.spritesheet(a.chiave, file,
      { frameWidth: a.fotogramma![0], frameHeight: a.fotogramma![1] });
    else scene.load.atlas(a.chiave, file, BASE + a.atlante!);
  }
}

export function createBlenderAnimations(scene: Phaser.Scene, entries: AssetEntry[]) {
  for (const a of entries) {
    if (a.tipo !== "atlante") continue;
    for (const [name, anim] of Object.entries(a.animazioni ?? {})) {
      scene.anims.create({
        key: `${a.chiave}-${name}`,                 // es. personaggi-eroe-cammina
        frames: scene.anims.generateFrameNames(a.chiave,
          { prefix: `${name}_`, start: 1, end: anim.fotogrammi, zeroPad: 4 }),
        frameRate: anim.fps, repeat: anim.ripeti,
      });
    }
  }
}
```

  `BootScene` carica il manifesto con `this.load.json("blender", "assets/blender/assets.json")`;
  `PreloadScene` chiama `loadBlenderAssets` con una barra di avanzamento e,
  finito il caricamento, `createBlenderAnimations`. Controlla le firme di
  `load.atlas`, `load.spritesheet` e `generateFrameNames` nelle skill di
  Phaser (`loading-assets`, `animations`).
- Lo sviluppatore del gioco **non crea né modifica** file in
  `public/assets/` tranne `public/assets/placeholders/`. Se un asset manca,
  genera un segnaposto via codice e annota nel risultato quale asset serve
  (sarà una Story `asset`):

```ts
const g = this.add.graphics();
g.fillStyle(0x4caf50).fillRect(0, 0, 32, 32);
g.generateTexture("player-placeholder", 32, 32);
g.destroy();
```

- **Asset SVG generati** (skill `svg-assets`) in `public/assets/generated/`:
  sprite sheet `<atlante>.png/.json` e `manifest.json` con l'ancora di ogni
  frame; si usano con `this.load.atlas(...)` e `setOrigin` con l'ancora.
- Asset forniti dall'umano (grafica più elaborata, audio): altre cartelle di
  `public/assets/`, da non modificare.

## 5. Input

- Tastiera: frecce + WASD; **controller** dal primo giorno (giocatori Steam e
  Steam Deck): `this.input.gamepad` (skill di Phaser `input-keyboard-mouse-touch`).
- Mouse e touch con `pointerdown` e `pointermove` dove ha senso.
- Tutti i comandi in un unico modulo (`logic/controls.ts`) per poterli
  rimappare; menu navigabili senza mouse.
- Pausa automatica quando la finestra perde il fuoco.

## 6. Ciclo di gioco

- Usa sempre `delta` (millisecondi) in `update(time, delta)`: velocità in
  unità al secondo, `pos += speed * delta / 1000`.
- Niente allocazioni dentro `update` (niente `new`, array o closure a ogni frame):
  riusa gli oggetti.
- Per proiettili, nemici e particelle usa un **pool**:
  `this.physics.add.group({ maxSize: 50 })` con `get()` e `killAndHide()`.
- La HUD va in una `UIScene` separata, avviata in parallelo
  (`this.scene.launch("UIScene")`), e comunica con la scena di gioco tramite eventi.
- Usa il sistema `time` di Phaser per i ritardi, mai `setTimeout`.

## 7. Matematica isometrica (2:1)

Tile larghe `W` e alte `H = W / 2` (es. 64×32). Origine della mappa in `(originX, originY)`.

```ts
// src/game/iso/iso.ts — PURO, coperto da test
export const TILE_W = 64;
export const TILE_H = 32;

/** Griglia → schermo (centro della tile) */
export function gridToScreen(gx: number, gy: number, originX = 0, originY = 0) {
  return {
    x: originX + (gx - gy) * (TILE_W / 2),
    y: originY + (gx + gy) * (TILE_H / 2),
  };
}

/** Schermo → griglia (per il clic del mouse) */
export function screenToGrid(sx: number, sy: number, originX = 0, originY = 0) {
  const x = (sx - originX) / (TILE_W / 2);
  const y = (sy - originY) / (TILE_H / 2);
  return { gx: Math.floor((x + y) / 2), gy: Math.floor((y - x) / 2) };
}

/** Profondità di disegno: più in basso sullo schermo = davanti */
export function isoDepth(gx: number, gy: number, z = 0) {
  return (gx + gy) * 10 + z;
}
```

Regole:
- Assegna sempre la profondità a sprite e oggetti: `sprite.setDepth(isoDepth(gx, gy))`.
  Aggiornala quando un'entità si muove.
- Ancora gli sprite in basso al centro: `setOrigin(0.5, 1)`, così la base
  poggia sulla tile.
- L'altezza (`z`) sposta lo sprite verso l'alto: `y - z * TILE_H`.
- Per il movimento libero (non a scatti) usa coordinate di griglia frazionarie
  nella logica e converti solo al momento di disegnare.

### Mappe Tiled isometriche

Phaser supporta le mappe Tiled con orientamento **isometric**:

```ts
const map = this.make.tilemap({ key: "level1" });
const tiles = map.addTilesetImage("iso-tiles", "iso-tiles")!;
const ground = map.createLayer("Ground", tiles, originX, originY)!;
// tile sotto il puntatore
const p = this.input.activePointer;
const tile = ground.worldToTileXY(p.worldX, p.worldY);
```

### 2.5D "finto 3D"

Se serve una camera 3D vera (rotazione, prospettiva), Phaser non basta: usa
**Three.js** con `OrthographicCamera` inclinata. Prima di cambiare libreria,
fermati e riferiscilo con la motivazione.

## 8. Web o Steam

Il gioco resta un sito: funziona nel browser **e** dentro l'involucro
Electron (skill `steam-release`). Un solo file conosce la differenza,
`src/services/platform.ts`:

```ts
type DesktopBridge = {
  steamStatus(): Promise<{ available: boolean; player: string | null }>;
  unlockAchievement(id: string): Promise<boolean>;
  authTicket(): Promise<string | null>;   // biglietto Steam per il backend (§9)
  quit(): Promise<void>;
};
declare global { interface Window { desktop?: DesktopBridge } }

export const isDesktop = () => typeof window.desktop !== "undefined";
```

Il resto del gioco chiama funzioni come `unlockAchievement("FIRST_BOSS")`,
che sul web non fanno nulla. Uscita dal gioco nel menu solo se `isDesktop()`.

## 9. Stato, salvataggi, accesso e classifiche

- Lo stato di gioco (`logic/state.ts`) è un oggetto serializzabile in JSON
  con un numero di versione dello schema e una migrazione per ogni versione.
- Salvataggio locale sempre (`localStorage` dentro `try/catch`): il gioco
  funziona offline. Su Steam lo sincronizza Steam Auto-Cloud (skill
  `steam-release`).
- **Accesso** (Firebase Auth): sul web anonimo (eventualmente collegabile a
  Google); su Steam con l'identità Steam: il gioco chiede
  `window.desktop.authTicket()`, lo manda alla funzione `accessoSteam` del
  backend, che lo verifica con le Web API di Steam e restituisce un token
  personalizzato per `signInWithCustomToken`. Il popup di Google dentro
  Electron non si usa.
- Salvataggio online con Firebase (skill `firebase-web`): `saves/{uid}`,
  leggibile e scrivibile solo dal proprietario; in caso di conflitto vince il
  più recente e l'altro resta come copia.
- **Mai fidarsi del punteggio del client** (vedi sotto).

### 9.1 Anti-cheat (giochi con classifiche, premi o multigiocatore)

Tutto quello che gira nel browser è modificabile: velocità, vita, punteggio,
timer. Il client **propone**, il server **decide**.

- **Punteggi:** il client invia non solo il punteggio ma un riassunto della
  partita (durata, eventi principali con timestamp, seed del livello); la
  Function controlla che sia **plausibile** (punti per secondo, numero di
  azioni al secondo umanamente possibile, durata minima) e lo rifiuta altrimenti.
  Per giochi deterministici può **rigiocare** la sequenza di input dal seed.
- **Sessioni:** la partita inizia con una chiamata al server che crea
  `sessions/{id}` (inizio, seed); il punteggio è accettato una sola volta per
  sessione e solo dopo il tempo minimo.
- **Limiti:** al massimo N invii di punteggio per utente al minuto; App Check
  sulle callable; account anonimi esclusi dalle classifiche pubbliche se i
  requisiti lo consentono.
- **Classifiche:** scritte solo dalle Function (regole Firestore: lettura
  pubblica, scrittura negata ai client); un amministratore può rimuovere un
  punteggio e bloccare l'account.
- **Economia di gioco** (monete, oggetti, acquisti): il saldo vive sul server e
  cambia solo con Function in transazione; mai un campo `coins` scrivibile dal client.
- **Multigiocatore:** posizione e azioni del giocatore sono validate dal
  server (velocità massima, cooldown); gli altri client ricevono lo stato
  deciso dal server, non quello inviato dal giocatore.
- Il codice minificato **non** è una protezione: non nascondere segreti o
  logica di premio nel client.

## 10. Prestazioni

- Obiettivo: 60 fps su un portatile medio e su Steam Deck; bundle iniziale
  ≤ 2 MB (asset esclusi).
- Carica i livelli in modo lazy (`import()` e caricamento per livello).
- Disattiva la fisica sugli oggetti statici; usa gruppi statici.
- Limita gli oggetti visibili con il culling della camera.
- Un atlante per famiglia di sprite; niente texture oltre 4096 px.

## 11. Audio e testi

- Sul web l'audio parte solo dopo un'interazione; volumi separati per musica
  ed effetti, salvati nelle impostazioni.
- Scritte in `src/texts/it.ts`, mai dentro le immagini.
- Opzione per ridurre lampi e scuotimenti della camera.

## 12. Test

- **Vitest** sulla logica pura: `iso/`, `logic/` (movimento, collisioni,
  regole, punteggio, migrazioni dei salvataggi). Non istanziare Phaser nei
  test unitari.
- Test minimi obbligatori per la matematica isometrica: andata e ritorno
  `screenToGrid(gridToScreen(x, y))` per alcune tile, e ordinamento della profondità.
- **Playwright** (`app/frontend/e2e`, subagente `e2e-runner`): il gioco si
  apre senza errori in console, il canvas c'è, `__GAME_READY__` diventa vero,
  dal menu si avvia una partita con la tastiera.
- Il **controllo nel browser** lo esegue anche il revisore: avvia la build,
  aspetta `__GAME_READY__`, verifica che non ci siano errori JavaScript e guarda
  uno screenshot.
- Il divertimento e la sensazione dei comandi **non** si testano in
  automatico: descrivi nel risultato come provarli a mano (tastiera e controller).
