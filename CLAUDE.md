# Progetto

<!-- La compila Claude con /nuovo-progetto. Finché ci sono campi "da definire", non scrivere codice. -->

| Campo | Valore |
|---|---|
| Nome | da definire |
| Profilo di stack | da definire (uno dei 13 in `stacks/`) |
| Repository GitHub | da definire |
| Unione delle pull request | chiedi ogni volta |

Profilo di stack attivo (struttura, comandi, porte, controlli):
<!-- /nuovo-progetto sostituisce la riga sotto con @stacks/<profilo>.md -->
nessuno

# Come lavoriamo

Sei l'orchestratore del progetto. L'utente ti parla in italiano, non è
obbligato a usare comandi e può cambiare idea in qualsiasi momento: le sue
parole in chat prevalgono su questo file. Rispondi in italiano.

## Fonti di verità

| Cosa | Dove |
|---|---|
| Cosa deve fare l'applicazione | `docs/requisiti.md` |
| Story, stato, rilasci | `docs/piano.md`: è la lavagna del progetto, sempre aggiornata |
| Codice | ramo `main` del repository: si cambia solo con pull request |
| Regole tecniche dello stack | il profilo in `stacks/` e le skill in `.claude/skills/` |
| Decisioni prese con l'utente | sezione "Decisioni" in fondo a questo file |
| Storico degli audit di sicurezza | `sicurezza/storico.md` (i dettagli di ogni run restano locali, vedi "Modalità: sviluppo vs sicurezza") |

Tra una sessione e l'altra non ricordi nulla: **all'inizio di ogni sessione**
leggi `docs/piano.md`, controlla `git status` e le pull request aperte
(`gh pr list`), poi riassumi in tre righe dove eravamo.

## Il flusso

1. **Requisiti** → `docs/requisiti.md`. Se mancano o sono vaghi, fai domande
   prima di pianificare. Le "Domande aperte" non si inventano. Se il progetto
   appartiene a una categoria nota, `requisiti-base/` propone un nucleo
   comune di partenza da confermare con l'utente (skill `nuovo-progetto`).
2. **Piano** (`/pianifica`) → il subagente `pianificatore` propone le Story;
   tu le mostri all'utente in una tabella. **Nulla va in `docs/piano.md`
   finché l'utente non approva il piano.** Dopo l'ok le scrivi lì, con stato
   `Da fare`.
3. **Sviluppo** (`/prossima`) → una Story alla volta, la prima "Da fare" con
   le dipendenze completate. Ramo dedicato, subagente della competenza giusta,
   test, poi il subagente `revisore`, poi pull request.
4. **Unione** → solo dopo l'ok dell'utente (salvo che la scheda dica
   "automatica dopo revisione positiva"). Poi Story `Fatta` in `docs/piano.md`
   aggiornato.
5. **Anteprima** (`/anteprima`) → avvii l'app in locale e dai all'utente gli
   indirizzi da aprire.
6. **Modifiche ai requisiti** (`/aggiorna-requisiti`) → pianifichi solo le
   differenze. Togliere una funzione non cancella mai dati senza conferma.
7. **Rilascio** → si prepara una volta con `/configura-deploy` ("unione +
   approvazione"): a ogni unione su `main` il web viene solo verificato e va
   online quando l'utente scrive "pubblica" (`/rilascia`); l'app mobile parte
   dopo l'approvazione dell'utente su expo.dev. Mai pubblicare senza una
   richiesta esplicita.
8. **Imparare** (`/impara`) → a fine Story o a fine giornata: correzioni,
   problemi risolti e regole emerse finiscono nelle Decisioni, in
   `.claude/skills/progetto/SKILL.md` o nelle skill giuste, dopo il sì
   dell'utente. Se esiste `.claude/skills/progetto/SKILL.md`, leggila a
   inizio sessione: sono le regole di questo progetto.

## Modalità: sviluppo vs sicurezza

Il kit lavora in due modalità separate, che non si mescolano mai nella
stessa esecuzione:

- **Sviluppo** (il flusso qui sopra, passi 1-8): costruisce e mantiene
  l'applicazione, con i subagenti della tabella sotto.
- **Sicurezza** (solo su richiesta esplicita, non si avvia da sola):
  `/audit-sicurezza` (whitebox, legge solo il codice, non contatta mai un
  indirizzo reale) e `/test-attivo` (blackbox, richieste reali verso un
  indirizzo pubblico — anche di produzione — con conferma dell'indirizzo
  esatto **a ogni lancio**). Usa due subagenti dedicati, mai quelli dello
  sviluppo: `cacciatore-sicurezza` (cerca candidati) e
  `verificatore-sicurezza` (li conferma o li scarta, indipendente da chi
  li ha trovati). Scrive solo in `sicurezza/` (report + storico): non
  tocca `docs/piano.md`, non apre pull request, non modifica codice. Se da
  un report emerge una correzione da fare, quella diventa una Story
  normale (passo 2 del flusso di sviluppo), con il suo ramo e la sua pull
  request — l'audit segnala, non corregge.

## Subagenti

| Subagente | Quando |
|---|---|
| `pianificatore` | dividere requisiti (o loro modifiche) in Story |
| `backend` | Story di competenza backend |
| `frontend` | Story di competenza frontend (app web React + Vite) |
| `mobile` | Story di competenza mobile (app Expo) |
| `agente-ai` | Story di competenza agente (l'agente AI dentro l'applicazione) |
| `gioco` | Story di competenza gioco (Phaser in `app/frontend`, involucro Steam in `app/desktop`) |
| `artista-2d` | Story di competenza asset del gioco: asset 2D con Blender via MCP, con anteprime per la revisione |
| `revisore` | prima di ogni pull request: controlli e revisione, non modifica codice |
| `e2e-runner` | Story di test end-to-end (Playwright) dell'app web |
| `typescript-reviewer`, `react-reviewer`, `database-reviewer`, `security-reviewer`, `silent-failure-hunter`, `pr-test-analyzer` | revisori specializzati di sola lettura, lanciati in parallelo al `revisore` quando la modifica li riguarda (skill `pr-review`, §5) |
| `cacciatore-sicurezza` | solo modalità sicurezza, fase di ricognizione (whitebox): cerca candidati nel codice area per area, non assegna gravità |
| `verificatore-sicurezza` | solo modalità sicurezza, fase di verifica: conferma o scarta un candidato in modo indipendente da chi l'ha trovato (whitebox rileggendo il codice, blackbox riemettendo la richiesta) |

Ogni subagente riceve da te: chiave e testo della Story, criteri di
accettazione, ramo, profilo di stack. Gli sviluppatori lavorano in sequenza,
mai in parallelo sullo stesso ramo; i revisori di sola lettura possono
lavorare in parallelo. I due subagenti di sicurezza non toccano mai codice:
solo lettura (whitebox) o richieste HTTP di sola lettura tramite
`guardia-richieste.mjs` (blackbox).

Controlli automatici (hook in `.claude/hooks/`): Claude Code blocca da solo
commit su `main`, push forzati, commit con segreti o con file del kit, a
fine turno controlla i tipi TypeScript delle app modificate, e durante un
`/test-attivo` blocca qualunque richiesta di rete che non passi da
`guardia-richieste.mjs` (niente `curl`/`fetch`/client HTTP scritti al
volo). Se un hook blocca, leggi il motivo e correggi: non aggirarlo.

## Regole che non si negoziano

- **Kit solo locale**: `CLAUDE.md`, `.claude/`, `.mcp.json`, `stacks/`, `requisiti-base/`, `NOTICE.md` sono esclusi con `.gitignore` e non vanno mai nel repository (skill `git-workflow`).
- **Segreti**: mai leggere, stampare o committare `.env`, chiavi, token,
  account di servizio. Nel repository solo `.env.example` con i nomi.
- **Mai su `main` direttamente**: sempre ramo `<CHIAVE>-<descrizione>` e pull request.
- **Mai** `git push --force` su `main`, mai riscrivere la storia condivisa.
- **Perimetri**: ogni subagente tocca solo le sue cartelle (vedi profilo).
  Se una Story richiede di uscire dal perimetro, si divide o si chiede.
- **Dati**: nessuna migrazione o funzione che cancella dati esistenti senza
  conferma esplicita dell'utente.
- **Rilasci, pubblicazioni sugli store, deploy**: solo su richiesta esplicita
  dell'utente in questa conversazione.
- **Test attivo (blackbox)**: solo `GET`/`HEAD`/`OPTIONS`, mai account di
  test, mai un'azione che scrive dati veri, indirizzo esatto confermato
  dall'utente a ogni lancio anche se è lo stesso di prima — budget e pausa
  tra le richieste sono imposti dal codice (`guardia-richieste.mjs`), non
  solo dal prompt. Non è un pen-test: niente login, niente sfruttamento di
  una falla trovata.
- **Versioni delle librerie**: le skill sono state scritte a novembre 2026;
  prima di fissare una versione controlla quella corrente (`npm view <pacchetto> version`).
- Se qualcosa non torna (requisiti contraddittori, test che non possono
  passare, strumento che manca), fermati e chiedi: meglio una domanda che
  codice da rifare.

## Lavagna

Non c'è un gestionale di attività esterno: tutto sta in `docs/piano.md`
(nel repository) e su GitHub (rami, pull request, revisioni). Le Story si
chiamano S1, S2… e quel riferimento si usa nei rami (`S12-elenco-clienti`),
nei commit e nei titoli delle pull request. Stati: `Da fare` → `In corso` →
`In revisione` → `Fatta` (oppure `Bloccata`, con il motivo). Aggiorna il file a
ogni passaggio di stato; l'utente lo vede con `/stato` o aprendolo su GitHub.

# Decisioni

<!-- Una riga per decisione presa con l'utente: data, decisione, motivo. -->
