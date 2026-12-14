/** Impacchettamento a ripiani (shelf packing) e JSON "Hash" per Phaser: this.load.atlas(key, png, json). */
export interface Sprite { name: string; width: number; height: number }
export interface Placed extends Sprite { x: number; y: number }

export function packShelves(sprites: Sprite[], maxWidth = 1024, padding = 2): { placed: Placed[]; width: number; height: number } {
  // ordine stabile: più alti prima, poi per nome (output deterministico)
  const sorted = [...sprites].sort((a, b) => b.height - a.height || a.name.localeCompare(b.name));
  const placed: Placed[] = [];
  let x = padding, y = padding, shelf = 0, width = 0;
  for (const s of sorted) {
    if (s.width + 2 * padding > maxWidth) throw new Error(`Sprite ${s.name} più largo dell'atlante (${maxWidth}px)`);
    if (x + s.width + padding > maxWidth) {
      x = padding;
      y += shelf + padding;
      shelf = 0;
    }
    placed.push({ ...s, x, y });
    x += s.width + padding;
    shelf = Math.max(shelf, s.height);
    width = Math.max(width, x);
  }
  return { placed, width, height: y + shelf + padding };
}

export function phaserAtlas(image: string, placed: Placed[], size: { width: number; height: number }) {
  const frames: Record<string, unknown> = {};
  for (const p of [...placed].sort((a, b) => a.name.localeCompare(b.name))) {
    frames[p.name] = {
      frame: { x: p.x, y: p.y, w: p.width, h: p.height },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: p.width, h: p.height },
      sourceSize: { w: p.width, h: p.height },
    };
  }
  return { frames, meta: { app: "mas-assets", image, format: "RGBA8888", size: { w: size.width, h: size.height }, scale: "1" } };
}
