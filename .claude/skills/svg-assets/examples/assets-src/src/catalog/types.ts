export interface Style {
  palette: Record<string, string>;
  icon: { size: number; stroke: number; color: string };
  iso: { tileWidth: number; tileHeight: number; outline: string; outlineWidth: number };
  shading: { top: number; left: number; right: number };
}
/** Icona vettoriale: resta SVG (interfaccia del gestionale) ed entra anche nell'anteprima. */
export interface IconAsset { kind: "icon"; name: string; svg: (s: Style) => string }
/** Sprite: SVG rasterizzato in PNG e messo nello sprite sheet `atlas`. `anchor` = punto di appoggio (0..1). */
export interface SpriteAsset { kind: "sprite"; atlas: string; name: string; svg: (s: Style) => string; anchor: { x: number; y: number } }
export type Asset = IconAsset | SpriteAsset;
