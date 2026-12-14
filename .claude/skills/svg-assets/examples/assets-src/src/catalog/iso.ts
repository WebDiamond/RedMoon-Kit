import { bounds, prism, tileDiamond, type IsoStyle } from "../lib/iso.ts";
import { svg } from "../lib/svg.ts";
import type { SpriteAsset, Style } from "./types.ts";

const isoStyle = (s: Style): IsoStyle => ({ ...s.iso, shading: s.shading });

const tile = (name: string, color: string): SpriteAsset => ({
  kind: "sprite",
  atlas: "iso",
  name,
  anchor: { x: 0.5, y: 0.5 },
  svg: (s) => {
    const st = isoStyle(s);
    const pad = st.outlineWidth;
    return svg(st.tileWidth + 2 * pad, st.tileHeight + 2 * pad, tileDiamond(s.palette[color]!, st, st.tileWidth / 2 + pad, pad));
  },
});

/** Oggetto a parallelepipedo; ancora sul vertice inferiore della base (dove "tocca terra"). */
const block = (name: string, w: number, d: number, h: number, color: string): SpriteAsset => ({
  kind: "sprite",
  atlas: "iso",
  name,
  svg: (s) => {
    const st = isoStyle(s);
    const b = bounds(w, d, h, st);
    const pad = st.outlineWidth;
    return svg(Math.ceil(b.width + 2 * pad), Math.ceil(b.height + 2 * pad), prism(0, 0, w, d, h, s.palette[color]!, st, b.ox + pad, b.oy + pad));
  },
  anchor: { x: 0.5, y: 1 },
});

export const isoSprites: SpriteAsset[] = [
  tile("tile-grass", "grass"),
  tile("tile-floor", "floor"),
  block("crate", 0.5, 0.5, 0.5, "wood"),
  block("shelf", 1, 0.4, 1.5, "metal"),
  block("building-small", 2, 2, 2, "primary"),
];
