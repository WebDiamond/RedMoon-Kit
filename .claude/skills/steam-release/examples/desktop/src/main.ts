import { app, BrowserWindow, ipcMain, net, protocol, shell } from "electron";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { resolveGameFile } from "./paths";
import { connectSteam, isAllowedAchievement, offlineSteam, TICKET_IDENTITY, type SteamPort } from "./steam";

// Il gioco si serve da app://game/ (non file://): stessa origine per fetch/XHR di Phaser
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const gameRoot = app.isPackaged ? path.join(process.resourcesPath, "game") : path.join(__dirname, "../../frontend/dist");
const allowed: string[] = JSON.parse(readFileSync(path.join(__dirname, "../achievements.json"), "utf8")).allowed;
let steam: SteamPort = offlineSteam;

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800, // risoluzione dello Steam Deck
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // Link esterni nel browser di sistema, solo https; nessuna nuova finestra dentro l'app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("app://game/")) e.preventDefault();
  });
  void win.loadURL("app://game/index.html");
}

app.whenReady().then(() => {
  protocol.handle("app", (req) => {
    const file = resolveGameFile(gameRoot, req.url);
    return file ? net.fetch(pathToFileURL(file).toString()) : new Response("Not found", { status: 404 });
  });
  // Solo in sviluppo: legge app/desktop/.env (es. STEAM_DEV_APP_ID=480), mai nel pacchetto.
  if (!app.isPackaged) {
    try { process.loadEnvFile(path.join(__dirname, "../.env")); } catch { /* nessun .env: va bene */ }
  }
  const dev = process.env.STEAM_DEV_APP_ID ? Number(process.env.STEAM_DEV_APP_ID) : undefined;
  steam = connectSteam(() => require("@pipelab/steamworks.js"), dev);

  ipcMain.handle("steam:status", () => ({ available: steam.available, player: steam.playerName() }));
  ipcMain.handle("steam:achievement", (_e, id: unknown) => (isAllowedAchievement(id, allowed) ? steam.unlock(id) : false));
  ipcMain.handle("steam:ticket", () => steam.ticket(TICKET_IDENTITY));
  ipcMain.handle("app:quit", () => app.quit());

  createWindow();
});

app.on("window-all-closed", () => app.quit());
