// Grafico SU MISURA in SVG puro (nessuna libreria): indicatore a semicerchio con soglie.
// Stesso schema per qualsiasi grafico non coperto da Recharts: dati → geometria (funzione pura) → SVG.
export interface GaugeProps { label: string; value: number; min?: number; max: number; warnAt: number; dangerAt: number; unit?: string }

/** Punto sull'arco per una frazione 0..1 (0 = sinistra, 1 = destra). Esportata per i test. */
export function arcPoint(t: number, cx: number, cy: number, r: number): [number, number] {
  const a = Math.PI * (1 - Math.min(1, Math.max(0, t)));
  return [+(cx + r * Math.cos(a)).toFixed(2), +(cy - r * Math.sin(a)).toFixed(2)];
}

export function GaugeChart({ label, value, min = 0, max, warnAt, dangerAt, unit = "" }: GaugeProps) {
  const t = (value - min) / (max - min);
  const [x0, y0] = arcPoint(0, 100, 100, 80);
  const [x1, y1] = arcPoint(1, 100, 100, 80);
  const [nx, ny] = arcPoint(t, 100, 100, 80);
  const color = value >= dangerAt ? "var(--chart-danger, #d64545)" : value >= warnAt ? "var(--chart-warn, #c27a00)" : "var(--chart-ok, #2e9e5b)";
  const state = value >= dangerAt ? "critico" : value >= warnAt ? "attenzione" : "nella norma";
  return (
    <svg viewBox="0 0 200 120" role="img" aria-label={`${label}: ${value}${unit} su ${max}${unit}, ${state}`} style={{ width: "100%", maxWidth: 320 }}>
      <path d={`M ${x0} ${y0} A 80 80 0 0 1 ${x1} ${y1}`} fill="none" stroke="var(--chart-track, #d9dee5)" strokeWidth={14} strokeLinecap="round" />
      <path d={`M ${x0} ${y0} A 80 80 0 0 1 ${nx} ${ny}`} fill="none" stroke={color} strokeWidth={14} strokeLinecap="round" />
      <text x={100} y={92} textAnchor="middle" fontSize={26} fontWeight={700} fill="currentColor">{value}{unit}</text>
      {/* lo stato è scritto, non affidato solo al colore */}
      <text x={100} y={112} textAnchor="middle" fontSize={11} fill="currentColor">{label} · {state}</text>
    </svg>
  );
}
