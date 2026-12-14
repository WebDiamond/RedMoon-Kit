---
name: blender-assets-2d
description: Creare gli asset 2D di un gioco Phaser con Blender comandato via MCP - personaggi animati, nemici, oggetti, tile, sfondi e icone renderizzati con camera ortogonale, impacchettati in atlanti con manifesto, anteprima per la revisione, controlli automatici e Git LFS. Usala per ogni Story di competenza asset e quando si tocca assets-src/ o app/frontend/public/assets/blender/.
---

# Asset 2D con Blender (via MCP)

## 1. Come è organizzato

```
assets-src/
├── STILE.md                      # guida di stile: palette, luce, vista, dimensioni
└── <categoria>/<nome>/           # es. personaggi/eroe, nemici/gelatina, tile/prato
    ├── asset.json                # cosa produrre (vedi §3)
    ├── genera.py                 # il codice Python eseguito in Blender: rigenera tutto
    ├── <nome>.blend              # sorgente Blender (Git LFS)
    ├── anteprima.png             # immagine per la revisione (Git LFS)
    └── render/                   # fotogrammi intermedi, esclusi da git
app/frontend/public/assets/blender/
├── assets.json                   # manifesto letto dal gioco (skill phaser-game, §4)
└── <categoria>/<nome>.png (+ .json)
```

Strumenti, dalla radice del progetto:
- `node scripts/asset/impacchetta.mjs assets-src/<categoria>/<nome>` (o `--tutti`):
  unisce i fotogrammi in un atlante, scrive il JSON per Phaser, aggiorna
  `assets.json` e produce `anteprima.png` su scacchiera;
- `node scripts/asset/controlla.mjs`: controlla nomi, file mancanti o
  orfani, dimensioni (max 4096 px), trasparenza, manifesto, regole LFS.
  Esce con errore se qualcosa non va: lo usano revisore e verifica automatica.

Entrambi richiedono `sharp` tra le devDependencies di `app/frontend`.

## 2. Blender e MCP

- Blender è installato sul PC dell'utente ed è **aperto** con l'addon
  *MCP for Blender* e il server avviato (pannello laterale `N` → scheda
  *MCP for Blender* → *Start MCP Server*). Server MCP del progetto: `blender`
  in `.mcp.json` (`uvx mcp-for-blender`, telemetria disattivata).
- Prima di iniziare chiama `get_addon_status`. Se non risponde, **fermati** e
  chiedi all'utente di aprire Blender e avviare il server: non cercare
  alternative.
- Strumenti che usi: `execute_blender_code`, `look` (guardare la scena dalla
  camera o da più angoli), `get_scene_info`, `get_addon_status`.
- **Vietati** (bloccati anche nelle impostazioni del kit): `generate_3d`,
  `search_assets`, `import_asset` e le integrazioni Poly Haven, Sketchfab,
  Hyper3D. Licenze incerte, costi e dati verso servizi esterni: tutto si
  costruisce con le primitive e i modificatori di Blender.
- Il Blender è quello dell'utente: lavora sempre nella scena dedicata
  all'asset (il modello lo fa da sé), non chiudere Blender, non cancellare le
  altre scene, non cambiare le preferenze.
- Il codice eseguito in Blender non usa rete, processi esterni
  (`subprocess`, `os.system`) né file fuori dalla cartella dell'asset.

## 3. asset.json

```json
{
  "tipo": "atlante",
  "dimensioneFotogramma": [96, 96],
  "vista": "laterale",
  "pixelArt": false,
  "animazioni": {
    "fermo":   { "fotogrammi": 4, "fps": 6 },
    "cammina": { "fotogrammi": 8, "fps": 12 },
    "salta":   { "fotogrammi": 6, "fps": 12, "ripeti": 0 }
  }
}
```

| Campo | Valori |
|---|---|
| `tipo` | `atlante` (sprite con animazioni o più fotogrammi), `griglia` (tile per mappe: si carica con dimensione fissa del fotogramma), `immagine` (sfondi, interfaccia, un solo fotogramma) |
| `dimensioneFotogramma` | in pixel; uguale per tutti i fotogrammi; per gli sfondi è la dimensione dell'immagine |
| `vista` | `laterale` (piattaforme), `dall-alto`, `isometrica` |
| `pixelArt` | `true` per bordi netti (render senza sfumature, ingrandimento "nearest") |
| `animazioni` | nome in minuscolo con trattini (`cammina-su`, `attacca`); `ripeti`: -1 ciclo infinito, 0 una volta |
| `colonne` | facoltativo, colonne dell'atlante (per le griglie di tile) |
| `chiave` | facoltativa; predefinita `<categoria>-<nome>`; è la chiave usata dal gioco |

Direzioni multiple: un'animazione per direzione (`cammina-su`, `cammina-giu`,
`cammina-lato`); il lato opposto si ottiene nel gioco con `setFlipX`.

## 4. Procedura per una Story

1. Leggi la Story, `assets-src/STILE.md` e gli asset vicini (stessa
   categoria) per restare coerente: palette, spessore dei contorni,
   direzione della luce, scala.
2. `get_addon_status`.
3. Crea la cartella, `asset.json` e `genera.py` partendo da
   `.claude/skills/blender-assets-2d/modello-genera.py`: adatta solo le
   sezioni "DA ADATTARE" (`costruisci_modello`, `posa`, parametri di stile).
4. Esegui il file in Blender con `execute_blender_code`, **sempre** così, in
   modo che ciò che gira sia esattamente il file salvato:

   ```python
   P = r"D:/progetti/<repo>/assets-src/<categoria>/<nome>/genera.py"
   exec(compile(open(P, encoding="utf-8").read(), "genera.py", "exec"),
        {"__file__": P, "__name__": "__main__"})
   ```

   Per provare il modello senza renderizzare tutto, commenta
   temporaneamente `renderizza(...)` in `principale()` e usa `look`.
5. Guarda il risultato con `look` (vista dalla camera). Correggi `genera.py`
   e riesegui finché la forma, i colori e l'inquadratura sono giusti: il
   soggetto è centrato, non tagliato, con margine di qualche pixel.
6. Con il render completo: `node scripts/asset/impacchetta.mjs
   assets-src/<categoria>/<nome>`, poi **apri `anteprima.png`** (strumento
   Read) e controlla ogni fotogramma: coerenza tra fotogrammi, ciclo senza
   scatti, trasparenza pulita.
7. `node scripts/asset/controlla.mjs` senza errori.
8. Commit sul ramo ricevuto: `asset.json`, `genera.py`, `<nome>.blend`,
   `anteprima.png`, i file in `app/frontend/public/assets/blender/` e `assets.json`.

Rigenerare senza finestra (anche per controllare che `genera.py` sia
completo): `blender --background --factory-startup --python
assets-src/<categoria>/<nome>/genera.py`.

## 5. Regole di stile e qualità

- **Camera ortogonale** fissa per tutto l'asset; la stessa `vista` e
  `scalaOrtogonale` per asset che compaiono insieme (stessa scala a schermo).
- **Gestione del colore "Standard"** (il modello la imposta): i colori nel
  PNG corrispondono a quelli della palette di `STILE.md`.
- **Trasparenza** per sprite e tile (`film_transparent`); gli sfondi
  possono essere opachi.
- **Dimensioni**: fotogrammi piccoli quanto basta (32–128 px per
  personaggi, 16–64 per pixel art, tile 32 o 64); atlanti sotto 4096 px di
  lato e possibilmente sotto 2 MB.
- **Animazioni cicliche**: l'ultimo fotogramma deve "tornare" al primo
  (il modello campiona `t = i/n`, quindi non ripete il primo fotogramma).
- **Stile cartoon**: materiali opachi (rugosità alta), una luce principale;
  per i contorni usa un modificatore Solidify con normali invertite e un
  materiale nero con backface culling, oppure Freestyle. Scegline uno in
  `STILE.md` e usalo sempre.
- **Pixel art**: render alla risoluzione finale con `pixelArt: true`; niente
  ridimensionamenti dopo il render.
- Nessun testo dentro le immagini (le scritte sono del gioco, traducibili).

## 6. Git LFS (una volta per progetto, Story di fondazione)

```
git lfs install
git lfs track "*.blend" "*.png" "*.wav" "*.ogg" "*.mp3"
```

`.gitattributes` va nel commit; in `.gitignore`: `assets-src/**/render/` e
`*.blend1`. Su GitHub Free sono inclusi 10 GiB di spazio e 10 GiB di
download al mese: ogni versione di un file pesante conta, quindi non
committare render di prova e non rigenerare asset senza motivo. La verifica
automatica scarica i file LFS (`actions/checkout` con `lfs: true`).

## 7. Revisione

Nella pull request di una Story asset il revisore:
- esegue `node scripts/asset/controlla.mjs`;
- apre ogni `anteprima.png` cambiata e la confronta con la Story e con
  `STILE.md`;
- controlla che `genera.py` non usi rete, processi o percorsi fuori dalla
  cartella.

Nella descrizione della pull request elenca gli asset con il percorso della
loro anteprima: GitHub mostra le immagini (anche quelle in LFS) nella scheda
dei file.
