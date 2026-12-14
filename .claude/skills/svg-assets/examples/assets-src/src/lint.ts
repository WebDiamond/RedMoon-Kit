import { readFileSync } from "node:fs";
import { icons } from "./catalog/icons.ts";
import { isoSprites } from "./catalog/iso.ts";
import type { Style } from "./catalog/types.ts";
import { isKebab, svgProblems } from "./lib/safety.ts";

const style = JSON.parse(readFileSync(new URL("../style.json", import.meta.url), "utf8")) as Style;
let errors = 0;
for (const a of [...icons, ...isoSprites]) {
  const issues = [...svgProblems(a.svg(style)), ...(isKebab(a.name) ? [] : ["nome non in kebab-case"])];
  for (const i of issues) console.error(`${a.name}: ${i}`);
  errors += issues.length;
}
for (const [k, v] of Object.entries(style.palette)) if (!/^#[0-9a-f]{6}$/i.test(v)) (console.error(`palette.${k}: ${v}`), errors++);
process.exit(errors ? 1 : 0);
