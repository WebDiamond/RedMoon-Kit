// Grafico standard con Recharts: barre con asse, griglia, tooltip e tabella alternativa.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { describe, type Point } from "./chart-data";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export function SalesChart({ title, data }: { title: string; data: Point[] }) {
  if (data.length === 0) return <p role="status">Nessun dato nel periodo selezionato.</p>;
  return (
    <figure>
      <figcaption>{title}</figcaption>
      {/* Il grafico è decorativo per i lettori di schermo: il contenuto è nel riassunto e nella tabella */}
      <div style={{ width: "100%", height: 280 }} role="img" aria-label={describe(title, data, eur.format)}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="label" tickLine={false} />
            <YAxis tickFormatter={(v: number) => eur.format(v)} width={72} tickLine={false} axisLine={false} />
            <Tooltip formatter={(v) => eur.format(Number(v))} />
            <Bar dataKey="value" name="Vendite" fill="var(--chart-1, #2f6fdb)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Mostra i dati in tabella</summary>
        <table>
          <thead><tr><th scope="col">Periodo</th><th scope="col">Vendite</th></tr></thead>
          <tbody>{data.map((p) => (<tr key={p.label}><th scope="row">{p.label}</th><td>{eur.format(p.value)}</td></tr>))}</tbody>
        </table>
      </details>
    </figure>
  );
}
