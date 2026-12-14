---
name: firebase-storage
description: >
  Cloud Storage for Firebase nel progetto: struttura dei percorsi, regole
  storage.rules (proprietario, ruoli da Firestore, tipo e dimensione), test
  delle regole con l'emulatore, caricamento da React con avanzamento,
  download sicuro (SDK, URL firmati a scadenza), elaborazione nelle Cloud
  Functions (miniature, controllo del tipo reale, quarantena), cancellazione
  e privacy, costi. Usala per ogni funzionalità con file caricati o scaricati:
  foto profilo, allegati, documenti, immagini di prodotto.
---

# Cloud Storage for Firebase

## 0. Chi fa cosa

| Parte | Competenza | File |
|---|---|---|
| Regole e test delle regole | backend | `storage.rules`, `app/backend/test/rules/` |
| Elaborazione (miniature, controlli, pulizia) | backend | `app/backend/src/triggers/` |
| Caricamento e visualizzazione | frontend | `app/frontend/src/features/**` |
| Abilitare Storage, CORS, regole di ciclo di vita | **umano** | console Firebase / `gcloud` |

Storage si abilita dalla console Firebase (piano Blaze). Le regole di Storage
che leggono Firestore (`firestore.get/exists`) richiedono un'autorizzazione
che la console chiede al primo deploy: segnalalo in `notesForHuman`.

## 1. Percorsi

Il percorso **è** il controllo di accesso: decidilo prima del codice.

```
users/{uid}/avatar/{file}                     foto profilo
users/{uid}/private/{file}                    documenti personali
organizations/{orgId}/attachments/{file}      allegati aziendali (gestionale)
intake/{uid}/{intakeId}/originale.<ext>       caricamenti da elaborare (OCR)
public/{...}                                  scritti SOLO dal backend (catalogo)
```

- Il nome file lo decide il codice (id o `originale.<ext>` dal tipo reale), mai
  il nome scelto dall'utente: quello si salva come metadato, sanificato.
- In Firestore si salva il **percorso** (`storagePath`), non l'URL.
- File immutabili: per sostituire si carica un file nuovo e si aggiorna il
  documento (le regole negano `update`). Evita cache vecchie e corse.

## 2. Regole (`storage.rules`)

Esempio completo e testato in `examples/storage.rules`. Regole fisse:

- **Tutto chiuso per default**; ogni `match` apre solo i metodi necessari.
- Scrittura: **proprietario o ruolo**, **tipo** con `request.resource.contentType.matches(...)`,
  **dimensione** con `request.resource.size`, **nome** con una regex sicura.
- **Mai `image/svg+xml` né `text/html`** dagli utenti: sono documenti attivi.
- Ruoli aziendali: `firestore.get(/databases/(default)/documents/organizations/$(orgId)/members/$(request.auth.uid)).data.role`.
  Ogni `firestore.get` costa una lettura: al massimo 2 per regola.
- `public/`: lettura aperta **solo con il commento** `// pubblico: <motivo>`
  sulla riga (il revisore blocca le letture aperte senza motivo e qualsiasi
  scrittura aperta); scrittura `if false`, scrive il backend con l'Admin SDK.
- Il contentType dichiarato dal client **non è una prova**: il controllo vero
  del tipo si fa nella Function (§5).

## 3. Test delle regole (obbligatori se cambi `storage.rules` o `firestore.rules`)

Esempio in `examples/test/rules/storage.rules.test.ts` (Vitest +
`@firebase/rules-unit-testing`): per ogni percorso almeno un caso permesso, un
utente sbagliato, un tipo vietato, un file troppo grande, un utente non loggato.

```jsonc
// app/backend/package.json
"scripts": {
  "test": "vitest run",                                        // esclude test/rules
  "test:rules": "vitest run --config vitest.rules.config.ts"
}
```

```ts
// app/backend/vitest.config.ts
import { configDefaults, defineConfig } from "vitest/config";
export default defineConfig({ test: { exclude: [...configDefaults.exclude, "test/rules/**"] } });

// app/backend/vitest.rules.config.ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["test/rules/**/*.test.ts"], fileParallelism: false, testTimeout: 20_000 } });
```

Esecuzione (dalla radice del repository, come fa il revisore):

```bash
firebase emulators:exec --only firestore,storage --project demo-progetto \
  "npm --prefix app/backend run test:rules"
```

Il progetto `demo-progetto` non esiste davvero: gli emulatori non usano credenziali
né rete. `firebase.json` deve avere le sezioni `storage` ed `emulators`
(vedi `templates/firebase.json`).

## 4. Caricamento dal frontend (React)

```tsx
import { ref, uploadBytesResumable, type UploadTask } from "firebase/storage";
import { storage } from "@/lib/firebase";

const MAX = 15 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function useUpload() {
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const task = useRef<UploadTask | null>(null);

  async function upload(file: File, path: string): Promise<string | null> {
    setError(null);
    if (!TYPES.includes(file.type)) return (setError("Formato non supportato (JPEG, PNG, WebP o PDF)."), null);
    if (file.size > MAX) return (setError("File troppo grande (massimo 15 MB)."), null);
    task.current = uploadBytesResumable(ref(storage, path), file, {
      contentType: file.type,
      customMetadata: { originalName: file.name.slice(0, 100) },
    });
    return new Promise((resolve) => {
      task.current!.on(
        "state_changed",
        (s) => setProgress(Math.round((s.bytesTransferred / s.totalBytes) * 100)),
        (e) => { setError(e.code === "storage/unauthorized" ? "Non hai i permessi per caricare qui." : e.code === "storage/canceled" ? null : "Caricamento non riuscito, riprova."); resolve(null); },
        () => resolve(path),
      );
    });
  }
  return { upload, progress, error, cancel: () => task.current?.cancel() };
}
```

- Barra di avanzamento, pulsante **Annulla**, messaggi in italiano.
- I controlli del client servono all'utente, non alla sicurezza (regole + Function).
- Dopo il caricamento salva `storagePath` nel documento Firestore **dal
  backend** (callable) se il documento ha regole di stato.

## 5. Elaborazione nel backend

```ts
import { onObjectFinalized } from "firebase-functions/storage";
import { getStorage } from "firebase-admin/storage";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

export const onUpload = onObjectFinalized({ region: "europe-west1", memory: "1GiB" }, async (event) => {
  const { name, bucket } = event.data;
  if (!name?.startsWith("users/") || name.includes("/thumbs/")) return; // evita il ciclo sui file generati
  const file = getStorage().bucket(bucket).file(name);
  const [buf] = await file.download();
  const real = await fileTypeFromBuffer(buf);
  if (!real || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(real.mime)) {
    await file.delete(); // tipo dichiarato falso: si elimina
    return;
  }
  if (real.mime.startsWith("image/")) {
    const thumb = await sharp(buf, { limitInputPixels: 40_000_000 }).rotate().resize(320, 320, { fit: "inside" }).webp().toBuffer();
    const dir = name.slice(0, name.lastIndexOf("/"));
    await getStorage().bucket(bucket).file(`${dir}/thumbs/${name.split("/").pop()}.webp`).save(thumb, { contentType: "image/webp" });
  }
});
```

- **Ciclo infinito:** una Function che scrive nello stesso bucket deve
  ignorare i propri file (prefisso o cartella dedicata).
- Rimozione dei metadati EXIF (`sharp().rotate()` senza `withMetadata`):
  possono contenere la posizione.
- File grandi: niente `download()` di tutto se basta l'intestazione (usa
  `createReadStream({ start: 0, end: 4100 })` per il tipo).

## 6. Download e visualizzazione

| Caso | Come |
|---|---|
| Immagine visibile agli utenti autorizzati | `getBlob(ref)` / `getBytes(ref)` dall'SDK: passa dalle regole |
| Link da condividere o file grandi privati | **URL firmato** generato da una callable dopo il controllo dei permessi: `file.getSignedUrl({ version: "v4", action: "read", expires: Date.now() + 15 * 60_000 })` (l'account di servizio deve avere *Service Account Token Creator*) |
| File pubblici (`public/`) | `getDownloadURL` va bene |

- `getDownloadURL` crea un link con token **valido per sempre e per chiunque
  lo abbia**: mai per file privati. Se un link trapela, il token si revoca
  dalla console (Storage → file → token di accesso).
- PDF e documenti caricati dagli utenti: scaricali con
  `Content-Disposition: attachment` (metadato `contentDisposition` nel
  caricamento o nell'URL firmato con `responseDisposition`), non aprirli nella
  pagina dell'app.

## 7. Cancellazione, privacy e costi

- Quando si elimina un documento o un utente, si eliminano i suoi file
  (trigger `onDocumentDeleted` o funzione di cancellazione account): diritto
  alla cancellazione (GDPR). Elenca i percorsi nella privacy policy.
- Caricamenti temporanei (`intake/`, bozze): regola di **ciclo di vita** sul
  bucket che li elimina dopo N giorni. La imposta l'umano:
  `gcloud storage buckets update gs://<bucket> --lifecycle-file=lifecycle.json`.
- Limite di caricamenti per utente sulle operazioni costose (contatore in
  transazione, skill `firebase-functions-backend` §8) e App Check attivo.
- **CORS** solo se il frontend legge i file con `fetch` dal dominio del bucket:
  `gcloud storage buckets update gs://<bucket> --cors-file=cors.json` con
  l'origine dell'app, mai `*` (compito dell'umano).

## 8. Controlli del revisore

- `storage.rules` è nel perimetro **backend**; il Deploy pubblica il target
  `storage` quando cambia.
- Bloccanti: scrittura aperta, lettura aperta senza `// pubblico:`, regole
  cambiate senza `test:rules`, test delle regole falliti nell'emulatore.
- In revisione: tipi e dimensioni limitati, niente SVG/HTML dagli utenti,
  niente `getDownloadURL` per file privati, Function che non si richiamano da sole.
