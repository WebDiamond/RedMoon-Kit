/**
 * Proiezione isometrica 2:1 (la stessa della skill phaser-game).
 * Coordinate di griglia (gx, gy) in tile, altezza gz in "unità tile" (1 = tileHeight px).
 */
import { shade } from "./color.ts";
import { el, pts } from "./svg.ts";

export interface IsoStyle {
  tileWidth: number;
  tileHeight: number;
  outline: string;
  outlineWidth: number;
  shading: { top: number; left: number; right: number };
}

export function toScreen(gx: number, gy: number, gz: number, s: Pick<IsoStyle, "tileWidth" | "tileHeight">): [number, number] {
  return [((gx - gy) * s.tileWidth) / 2, ((gx + gy) * s.tileHeight) / 2 - gz * s.tileHeight];
}

/** Rombo di una tile a terra con origine (0,0) nel vertice superiore. */
export function tileDiamond(color: string, s: IsoStyle, ox = 0, oy = 0): string {
  const p = (gx: number, gy: number) => {
    const [x, y] = toScreen(gx, gy, 0, s);
    return [x + ox, y + oy] as [number, number];
  };
  return el("polygon", {
    points: pts([p(0, 0), p(1, 0), p(1, 1), p(0, 1)]),
    fill: shade(color, s.shading.top),
    stroke: s.outline,
    "stroke-width": s.outlineWidth,
    "stroke-linejoin": "round",
  });
}

/**
 * Parallelepipedo (cassa, scaffale, edificio) di base w×d tile e altezza h, posizionato in (gx, gy).
 * Disegna solo le 3 facce visibili: sinistra, destra, sopra, con le ombre dello stile.
 */
export function prism(gx: number, gy: number, w: number, d: number, h: number, color: string, s: IsoStyle, ox = 0, oy = 0): string {
  const P = (x: number, y: number, z: number) => {
    const [sx, sy] = toScreen(x, y, z, s);
    return [sx + ox, sy + oy] as [number, number];
  };
  const x0 = gx, y0 = gy, x1 = gx + w, y1 = gy + d;
  const face = (points: [number, number][], factor: number) =>
    el("polygon", { points: pts(points), fill: shade(color, factor), stroke: s.outline, "stroke-width": s.outlineWidth, "stroke-linejoin": "round" });
  return [
    face([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, h), P(x0, y1, h)], s.shading.left), // faccia sinistra (verso +y)
    face([P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, h), P(x1, y0, h)], s.shading.right), // faccia destra (verso +x)
    face([P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)], s.shading.top), // sopra
  ].join("");
}

/** Riquadro (in px) che contiene un oggetto w×d×h tile: per dimensionare l'SVG e l'ancora. */
export function bounds(w: number, d: number, h: number, s: Pick<IsoStyle, "tileWidth" | "tileHeight">) {
  const width = ((w + d) * s.tileWidth) / 2;
  const height = ((w + d) * s.tileHeight) / 2 + h * s.tileHeight;
  // origine del vertice (0,0,0) dentro il riquadro
  return { width, height, ox: (d * s.tileWidth) / 2, oy: h * s.tileHeight };
}
