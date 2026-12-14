// Test delle regole di Storage con l'emulatore.
// Esecuzione: firebase emulators:exec --only firestore,storage --project demo-mas "npm --prefix app/backend run test:rules"
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";
import { doc, setDoc } from "firebase/firestore";

const ROOT = resolve(import.meta.dirname, "../../../..");
let env: RulesTestEnvironment;

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const big = (mb: number) => new Uint8Array(mb * 1024 * 1024 + 1);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-mas",
    storage: { rules: readFileSync(`${ROOT}/storage.rules`, "utf8") },
    firestore: { rules: readFileSync(`${ROOT}/firestore.rules`, "utf8") },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearStorage();
  await env.clearFirestore();
});

describe("foto profilo", () => {
  it("il proprietario carica un'immagine piccola", async () => {
    const s = env.authenticatedContext("anna").storage();
    await assertSucceeds(uploadBytes(ref(s, "users/anna/avatar/foto.png"), png, { contentType: "image/png" }));
  });
  it("un altro utente non può scrivere nella cartella di anna", async () => {
    const s = env.authenticatedContext("bruno").storage();
    await assertFails(uploadBytes(ref(s, "users/anna/avatar/foto.png"), png, { contentType: "image/png" }));
  });
  it("rifiuta tipi non ammessi (SVG, HTML) e file troppo grandi", async () => {
    const s = env.authenticatedContext("anna").storage();
    await assertFails(uploadBytes(ref(s, "users/anna/avatar/x.svg"), png, { contentType: "image/svg+xml" }));
    await assertFails(uploadBytes(ref(s, "users/anna/avatar/x.html"), png, { contentType: "text/html" }));
    await assertFails(uploadBytes(ref(s, "users/anna/avatar/big.png"), big(2), { contentType: "image/png" }));
  });
  it("chi non è loggato non legge", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), "users/anna/avatar/foto.png"), png, { contentType: "image/png" });
    });
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), "users/anna/avatar/foto.png")));
  });
});

describe("allegati dell'azienda", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "organizations/acme/members/op"), { role: "operator" });
      await setDoc(doc(ctx.firestore(), "organizations/acme/members/view"), { role: "viewer" });
    });
  });
  it("un operatore carica, un visualizzatore no, un esterno non legge", async () => {
    const path = "organizations/acme/attachments/ddt-12.pdf";
    await assertSucceeds(uploadBytes(ref(env.authenticatedContext("op").storage(), path), png, { contentType: "application/pdf" }));
    await assertFails(uploadBytes(ref(env.authenticatedContext("view").storage(), "organizations/acme/attachments/b.pdf"), png, { contentType: "application/pdf" }));
    await assertSucceeds(getBytes(ref(env.authenticatedContext("view").storage(), path)));
    await assertFails(getBytes(ref(env.authenticatedContext("estraneo").storage(), path)));
    await assertFails(deleteObject(ref(env.authenticatedContext("op").storage(), path)));
  });
});

describe("file pubblici", () => {
  it("nessun client può scrivere in public/", async () => {
    await assertFails(uploadBytes(ref(env.authenticatedContext("anna").storage(), "public/p.png"), png, { contentType: "image/png" }));
  });
});
