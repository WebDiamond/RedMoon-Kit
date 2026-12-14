/** Costruzione di SVG come stringhe: solo forme, nessun testo, nessun riferimento esterno. */
export type Attrs = Record<string, string | number>;

const esc = (v: string | number) =>
  String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function el(tag: string, attrs: Attrs, children = ""): string {
  const a = Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
  return children ? `<${tag}${a}>${children}</${tag}>` : `<${tag}${a}/>`;
}

export function svg(width: number, height: number, body: string, viewBox = `0 0 ${width} ${height}`): string {
  return el("svg", { xmlns: "http://www.w3.org/2000/svg", width, height, viewBox }, body) + "\n";
}

/** Punti per <polygon>, arrotondati a 2 decimali per avere output stabile. */
export const pts = (p: [number, number][]) => p.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(" ");
