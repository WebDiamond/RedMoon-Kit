// Logica pura dei grafici: preparazione dei dati e scale. Testabile senza browser.
export interface Point { label: string; value: number }

/** Somma per chiave (es. vendite per mese) mantenendo l'ordine delle chiavi fornito. */
export function sumBy<T>(rows: T[], key: (r: T) => string, value: (r: T) => number, order?: string[]): Point[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(key(r), (map.get(key(r)) ?? 0) + value(r));
  const keys = order ?? [...map.keys()];
  return keys.map((label) => ({ label, value: map.get(label) ?? 0 }));
}

/** Massimo "tondo" per l'asse (1, 2, 2.5, 5 × 10^n), così le tacche sono leggibili. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/** Tacche equidistanti da 0 a niceMax. */
export function ticks(max: number, count = 4): number[] {
  const top = niceMax(max);
  return Array.from({ length: count + 1 }, (_, i) => +((top / count) * i).toPrecision(12));
}

/** Riduce una serie lunga a `target` punti (media per gruppo): un grafico non mostra più punti dei pixel. */
export function downsample(points: Point[], target: number): Point[] {
  if (points.length <= target) return points;
  const size = Math.ceil(points.length / target);
  const out: Point[] = [];
  for (let i = 0; i < points.length; i += size) {
    const g = points.slice(i, i + size);
    out.push({ label: g[0]!.label, value: g.reduce((a, p) => a + p.value, 0) / g.length });
  }
  return out;
}

/** Testo alternativo: cosa dice il grafico a chi non lo vede. */
export function describe(title: string, points: Point[], fmt: (n: number) => string): string {
  if (points.length === 0) return `${title}: nessun dato.`;
  const max = points.reduce((a, p) => (p.value > a.value ? p : a));
  const min = points.reduce((a, p) => (p.value < a.value ? p : a));
  return `${title}: ${points.length} valori, massimo ${fmt(max.value)} (${max.label}), minimo ${fmt(min.value)} (${min.label}).`;
}
