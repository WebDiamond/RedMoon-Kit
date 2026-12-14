/**
 * Genera gli asset: icone SVG + sprite sheet PNG/JSON per Phaser + manifest + anteprima.
 * Output deterministico (niente date o valori casuali): il coordinatore lo ricostruisce e confronta.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { icons } from "./catalog/icons.ts";
import { isoSprites } from "./catalog/iso.ts";
import type { Asset, SpriteAsset, Style } from "./catalog/types.ts";
import { packShelves, phaserAtlas } from "./lib/pack.ts";
import { svgProblems, isKebab } from "./lib/safety.ts";

const OUT = new URL("../../app/frontend/public/assets/generated/", import.meta.url).pathname;
const PREVIEW = new URL("../.preview/", import.meta.url).pathname;
const style = JSON.parse(readFileSync(new URL("../style.json", import.meta.url), "utf8")) as Style;
const catalog: Asset[] = [...icons, ...isoSprites];

const raster = (svgText: string, scale = 1) =>
  sharp(Buffer.from(svgText), { density: 72 * scale, limitInputPixels: 16_000_000 }).png({ compressionLevel: 9 }).toBuffer();
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex").slice(0, 12);

// 1. Controlli prima di scrivere
const names = new Set<string>();
for (const a of catalog) {
  if (!isKebab(a.name)) throw new Error(`Nome non in kebab-case: ${a.name}`);
  if (names.has(a.name)) throw new Error(`Nome duplicato: ${a.name}`);
  names.add(a.name);
  const problems = svgProblems(a.svg(style));
  if (problems.length) throw new Error(`${a.name}: ${problems.join(", ")}`);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}icons`, { recursive: true });
mkdirSync(PREVIEW, { recursive: true });
const manifest: { icons: Record<string, unknown>; atlases: Record<string, unknown> } = { icons: {}, atlases: {} };

// 2. Icone: restano vettoriali
for (const a of catalog.filter((x) => x.kind === "icon")) {
  const text = a.svg(style);
  writeFileSync(`${OUT}icons/${a.name}.svg`, text);
  manifest.icons[a.name] = { file: `icons/${a.name}.svg`, size: style.icon.size, hash: sha(text) };
}

// 3. Sprite: PNG → un atlante per gruppo
const groups = new Map<string, SpriteAsset[]>();
for (const a of catalog) if (a.kind === "sprite") groups.set(a.atlas, [...(groups.get(a.atlas) ?? []), a]);
for (const [atlas, sprites] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  const rendered = await Promise.all(
    sprites.map(async (s) => {
      const buf = await raster(s.svg(style));
      const m = await sharp(buf).metadata();
      return { s, buf, width: m.width!, height: m.height! };
    }),
  );
  const { placed, width, height } = packShelves(rendered.map((r) => ({ name: r.s.name, width: r.width, height: r.height })));
  const byName = new Map(rendered.map((r) => [r.s.name, r]));
  const png = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(placed.map((p) => ({ input: byName.get(p.name)!.buf, left: p.x, top: p.y })))
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(`${OUT}${atlas}.png`, png);
  writeFileSync(`${OUT}${atlas}.json`, JSON.stringify(phaserAtlas(`${atlas}.png`, placed, { width, height }), null, 2) + "\n");
  manifest.atlases[atlas] = {
    image: `${atlas}.png`,
    data: `${atlas}.json`,
    hash: sha(png),
    frames: Object.fromEntries(sprites.map((s) => [s.name, { anchor: s.anchor }]).sort(([a], [b]) => String(a).localeCompare(String(b)))),
  };
}
writeFileSync(`${OUT}manifest.json`, JSON.stringify(manifest, null, 2) + "\n");

// 4. Anteprima (non pubblicata): griglia su scacchiera, a 2× per vederla bene
const cell = 160;
const items = await Promise.all(catalog.map((a) => raster(a.svg(style), 2)));
const cols = 4;
const rows = Math.ceil(items.length / cols);
const checker = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * cell}"><defs><pattern id="c" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff"/><rect width="8" height="8" fill="#e4e7eb"/><rect x="8" y="8" width="8" height="8" fill="#e4e7eb"/></pattern></defs><rect width="100%" height="100%" fill="url(#c)"/></svg>`,
);
const layers = await Promise.all(
  items.map(async (buf, i) => {
    const m = await sharp(buf).metadata();
    const fit = m.width! > cell - 16 || m.height! > cell - 16 ? await sharp(buf).resize(cell - 16, cell - 16, { fit: "inside" }).toBuffer() : buf;
    const f = await sharp(fit).metadata();
    return { input: fit, left: (i % cols) * cell + Math.round((cell - f.width!) / 2), top: Math.floor(i / cols) * cell + Math.round((cell - f.height!) / 2) };
  }),
);
await sharp(checker).composite(layers).png().toFile(`${PREVIEW}preview.png`);
writeFileSync(`${PREVIEW}preview.txt`, catalog.map((a, i) => `${i + 1}. ${a.name}`).join("\n") + "\n");
console.log(`Generati ${catalog.length} asset → ${OUT} (anteprima: ${PREVIEW}preview.png)`);
