import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveGameFile } from "../src/paths.ts";
import { connectSteam, isAllowedAchievement } from "../src/steam.ts";

test("app://game/ non esce dalla cartella del gioco", () => {
  assert.equal(resolveGameFile("/g", "app://game/index.html"), "/g/index.html");
  assert.equal(resolveGameFile("/g", "app://game/"), "/g/index.html");
  assert.equal(resolveGameFile("/g", "app://game/assets/generated/iso.png"), "/g/assets/generated/iso.png");
  // ".." e "%2e%2e" li normalizza già il parser degli URL: restano dentro la cartella
  assert.equal(resolveGameFile("/g", "app://game/../etc/passwd"), "/g/etc/passwd");
  assert.equal(resolveGameFile("/g", "app://game/%2e%2e/etc/passwd"), "/g/etc/passwd");
  // "/" codificato come %2f sfugge al parser: lo blocca il controllo sulla cartella
  assert.equal(resolveGameFile("/g", "app://game/..%2f..%2fetc%2fpasswd"), null);
  assert.equal(resolveGameFile("/g", "app://altro/index.html"), null);
});

test("obiettivi: solo quelli dell'elenco", () => {
  const allowed = ["FIRST_WIN"];
  assert.equal(isAllowedAchievement("FIRST_WIN", allowed), true);
  assert.equal(isAllowedAchievement("LEVEL_99", allowed), false);
  assert.equal(isAllowedAchievement({ toString: () => "FIRST_WIN" }, allowed), false);
});

test("senza Steam il gioco parte lo stesso", async () => {
  const s = connectSteam(() => { throw new Error("Steam non avviato"); });
  assert.equal(s.available, false);
  assert.equal(s.unlock("FIRST_WIN"), false);
  assert.equal(await s.ticket("firebase-accesso"), null);
});

test("biglietto di accesso in esadecimale, null se Steam non risponde", async () => {
  const finto = (fallisce: boolean) => () => ({
    init: () => ({
      localplayer: { getName: () => "Giocatore" },
      achievement: { activate: () => true },
      auth: {
        getAuthTicketForWebApi: async (identity: string) => {
          if (fallisce) throw new Error("timeout");
          assert.equal(identity, "firebase-accesso");
          return { getBytes: () => Buffer.from([0x0a, 0xff, 0x01]) };
        },
      },
    }),
    electronEnableSteamOverlay: () => {},
  });
  assert.equal(await connectSteam(finto(false)).ticket("firebase-accesso"), "0aff01");
  assert.equal(await connectSteam(finto(true)).ticket("firebase-accesso"), null);
});
