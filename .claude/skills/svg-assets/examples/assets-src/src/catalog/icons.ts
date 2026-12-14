import { el, svg } from "../lib/svg.ts";
import type { IconAsset, Style } from "./types.ts";

/** Icone 24×24 a tratto: stesso spessore, angoli arrotondati, un solo colore (currentColor non serve: colore dallo stile). */
const icon = (name: string, body: (c: string) => string): IconAsset => ({
  kind: "icon",
  name,
  svg: (s: Style) => {
    const c = s.palette[s.icon.color]!;
    const g = el("g", { fill: "none", stroke: c, "stroke-width": s.icon.stroke, "stroke-linecap": "round", "stroke-linejoin": "round" }, body(c));
    return svg(s.icon.size, s.icon.size, g, "0 0 24 24");
  },
});

export const icons: IconAsset[] = [
  icon("icon-box", () => el("path", { d: "M3 7l9-4 9 4v10l-9 4-9-4z" }) + el("path", { d: "M3 7l9 4 9-4M12 11v10" })),
  icon("icon-truck", () => el("path", { d: "M2 6h11v10H2zM13 10h4l4 4v2h-8z" }) + el("circle", { cx: 6, cy: 18, r: 2 }) + el("circle", { cx: 17, cy: 18, r: 2 })),
  icon("icon-warehouse", () => el("path", { d: "M3 21V9l9-6 9 6v12" }) + el("path", { d: "M7 21v-8h10v8M7 17h10" })),
  icon("icon-user", () => el("circle", { cx: 12, cy: 8, r: 4 }) + el("path", { d: "M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" })),
];
