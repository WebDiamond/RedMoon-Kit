import path from "node:path";

/**
 * Risolve una richiesta app://game/<percorso> in un file dentro la cartella del gioco.
 * null se il percorso esce dalla cartella (es. "../../segreti").
 */
export function resolveGameFile(gameRoot: string, requestUrl: string): string | null {
  const url = new URL(requestUrl);
  if (url.protocol !== "app:" || url.host !== "game") return null;
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
  const full = path.resolve(gameRoot, rel);
  const root = path.resolve(gameRoot) + path.sep;
  return full.startsWith(root) ? full : null;
}
