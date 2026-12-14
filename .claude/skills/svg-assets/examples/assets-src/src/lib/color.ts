/** Moltiplica i canali RGB per `factor` (0..1 scurisce, >1 schiarisce), con limiti 0..255. */
export function shade(hex: string, factor: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Colore non valido: ${hex}`);
  const n = parseInt(m[1]!, 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.max(0, Math.min(255, Math.round(c * factor))));
  return "#" + ch.map((c) => c.toString(16).padStart(2, "0")).join("");
}
