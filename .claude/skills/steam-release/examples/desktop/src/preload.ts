import { contextBridge, ipcRenderer } from "electron";

// Unica superficie esposta al gioco: niente Node, niente ipcRenderer generico
contextBridge.exposeInMainWorld("desktop", {
  steamStatus: (): Promise<{ available: boolean; player: string | null }> => ipcRenderer.invoke("steam:status"),
  unlockAchievement: (id: string): Promise<boolean> => ipcRenderer.invoke("steam:achievement", id),
  authTicket: (): Promise<string | null> => ipcRenderer.invoke("steam:ticket"),
  quit: (): Promise<void> => ipcRenderer.invoke("app:quit"),
});
