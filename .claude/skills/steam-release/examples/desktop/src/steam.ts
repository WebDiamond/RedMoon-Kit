/**
 * Steam vive SOLO nel processo principale. La finestra del gioco chiede azioni via IPC
 * e il main le valida (obiettivi solo da un elenco noto).
 */
export interface SteamPort {
  available: boolean;
  playerName(): string | null;
  unlock(achievement: string): boolean;
  /** Biglietto per le Web API di Steam, in esadecimale: il backend lo verifica e crea l'accesso Firebase. */
  ticket(identity: string): Promise<string | null>;
}

/** Deve coincidere con l'identità che il backend passa ad AuthenticateUserTicket. */
export const TICKET_IDENTITY = "firebase-accesso";

export function isAllowedAchievement(id: unknown, allowed: readonly string[]): id is string {
  return typeof id === "string" && /^[A-Z0-9_]{1,64}$/.test(id) && allowed.includes(id);
}

/** Versione senza Steam (sviluppo, test, avvio fuori dal client): il gioco funziona lo stesso. */
export const offlineSteam: SteamPort = {
  available: false,
  playerName: () => null,
  unlock: () => false,
  ticket: async () => null,
};

type SteamworksModule = {
  init(appId?: number): {
    localplayer: { getName(): string };
    achievement: { activate(name: string): boolean };
    auth: { getAuthTicketForWebApi(identity: string, timeoutSeconds?: number): Promise<{ getBytes(): Buffer }> };
  };
  electronEnableSteamOverlay(): void;
};

export function connectSteam(load: () => SteamworksModule, devAppId?: number): SteamPort {
  try {
    const sw = load();
    // Avviato da Steam: l'AppID arriva dal client. In sviluppo: STEAM_DEV_APP_ID (480 = app di prova di Valve)
    const client = sw.init(devAppId);
    sw.electronEnableSteamOverlay();
    return {
      available: true,
      playerName: () => client.localplayer.getName(),
      unlock: (a) => client.achievement.activate(a),
      ticket: async (identity) => {
        try {
          const t = await client.auth.getAuthTicketForWebApi(identity, 10);
          return t.getBytes().toString("hex");
        } catch {
          return null;
        }
      },
    };
  } catch {
    return offlineSteam;
  }
}
