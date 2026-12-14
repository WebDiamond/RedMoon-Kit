/** Stesse regole del coordinatore: un SVG servito dal sito non deve poter eseguire codice o caricare risorse. */
const RULES: [RegExp, string][] = [
  [/<script\b/i, "contiene <script>"],
  [/\son[a-z]+\s*=/i, "contiene attributi evento"],
  [/<foreignObject\b/i, "contiene <foreignObject>"],
  [/<(iframe|embed|object|audio|video|image|text)\b/i, "contiene elementi non ammessi (incorporati, immagini o testo)"],
  [/<!(DOCTYPE|ENTITY)\b/i, "contiene DOCTYPE/ENTITY"],
  [/\b(?:xlink:)?href\s*=\s*["']\s*(?!#)/i, "href verso risorse esterne"],
  [/url\(\s*["']?\s*(?!#)/i, "url() verso risorse esterne"],
  [/javascript:|@import\b/i, "contiene javascript: o @import"],
];
export const svgProblems = (svg: string) => RULES.filter(([re]) => re.test(svg)).map(([, m]) => m);
export const isKebab = (name: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
