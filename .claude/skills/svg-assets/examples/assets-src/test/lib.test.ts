import { test } from "node:test";
import assert from "node:assert/strict";
import { shade } from "../src/lib/color.ts";
import { bounds, toScreen } from "../src/lib/iso.ts";
import { packShelves, phaserAtlas } from "../src/lib/pack.ts";
import { svgProblems } from "../src/lib/safety.ts";
import { icons } from "../src/catalog/icons.ts";
import { isoSprites } from "../src/catalog/iso.ts";
import { readFileSync } from "node:fs";

const S = { tileWidth: 64, tileHeight: 32 };
const style = JSON.parse(readFileSync(new URL("../style.json", import.meta.url), "utf8"));

test("proiezione isometrica 2:1", () => {
  assert.deepEqual(toScreen(0, 0, 0, S), [0, 0]);
  assert.deepEqual(toScreen(1, 0, 0, S), [32, 16]);
  assert.deepEqual(toScreen(0, 1, 0, S), [-32, 16]);
  assert.deepEqual(toScreen(1, 1, 1, S), [0, 0]); // un tile in basso e uno in alto
  assert.deepEqual(bounds(1, 1, 0, S), { width: 64, height: 32, ox: 32, oy: 0 });
});

test("ombreggiatura", () => {
  assert.equal(shade("#808080", 0.5), "#404040");
  assert.equal(shade("#ffffff", 2), "#ffffff");
  assert.throws(() => shade("red", 1));
});

test("impacchettamento: niente sovrapposizioni, ordine stabile", () => {
  const sprites = [
    { name: "b", width: 50, height: 40 },
    { name: "a", width: 50, height: 40 },
    { name: "c", width: 30, height: 70 },
  ];
  const r = packShelves(sprites, 100, 2);
  for (const p of r.placed) for (const q of r.placed) {
    if (p === q) continue;
    const overlap = p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
    assert.equal(overlap, false, `${p.name} e ${q.name} si sovrappongono`);
  }
  assert.deepEqual(r, packShelves([...sprites].reverse(), 100, 2));
  assert.deepEqual(Object.keys(phaserAtlas("x.png", r.placed, r).frames), ["a", "b", "c"]);
});

test("gli SVG del catalogo sono sicuri", () => {
  for (const a of [...icons, ...isoSprites]) assert.deepEqual(svgProblems(a.svg(style)), [], a.name);
  assert.ok(svgProblems('<svg><script>alert(1)</script></svg>').length > 0);
  assert.ok(svgProblems('<svg><use href="https://x.y/a.svg#i"/></svg>').length > 0);
  assert.deepEqual(svgProblems('<svg><use href="#i"/></svg>'), []);
});
