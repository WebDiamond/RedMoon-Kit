---
name: requisiti-da-codice
description: Ricava i requisiti di un nuovo progetto leggendo il codice di un progetto di partenza esistente (questo stesso repository da rifare da zero, una cartella sul PC o un repository GitHub) senza modificarlo - funzioni, ruoli, entità e stati, regole di business con il file di origine, integrazioni - e li scrive in docs/requisiti.md con le anomalie da decidere e le domande aperte. Usala quando l'utente indica un progetto esistente come base dei requisiti (in /nuovo-progetto, /aggiorna-requisiti o a parole).
---

# Requisiti da un progetto di partenza

Il progetto di partenza è una **fonte da leggere**, non codice da copiare: il
nuovo progetto si scrive da capo nello stack del profilo scelto. La
migrazione dei dati è fuori perimetro, salvo che l'utente la chieda.

## 1. Accesso al codice (sola lettura)

- **Rifacimento nello stesso repository** (il kit è stato copiato dentro il
  repository del progetto esistente): prima di toccare qualsiasi file,
  1. controlla che il lavoro sia tutto salvato (`git status` pulito, a parte
     i file del kit) e di essere su `main` aggiornato;
  2. segna la versione di partenza con un'etichetta e pubblicala:
     `git tag partenza && git push origin partenza`;
  3. crea una copia di sola consultazione **fuori** dal repository:
     `git worktree add ../_partenza-<repo> partenza`
     (es. `D:\progetti\_partenza-<repo>`). Da qui in poi leggi solo da lì.
  Il vecchio codice viene tolto da `main` dalla prima pull request di
  `/nuovo-progetto` (§7), non prima.
- **Cartella sul PC**: deve stare **fuori** dal repository del nuovo progetto
  (es. `D:\progetti\_partenza\<nome>`). Claude Code chiede il permesso di
  leggerla; in alternativa l'utente lancia `/add-dir <percorso>`.
- **Repository GitHub**: clonalo fuori dal repository nuovo, di sola lettura:
  `gh repo clone <proprietario>/<repo> D:\progetti\_partenza\<repo> -- --depth 1`.
- **Mai** modificare, committare o eseguire comandi che scrivono nel progetto
  di partenza (niente `npm install`, migrazioni, script): solo lettura e
  ricerca (Read, Grep, Glob, `git log`).
- Non leggere `.env`, chiavi o file di credenziali del progetto di partenza:
  se un'integrazione ne usa, annota solo il **nome** della variabile.
- Progetti della società o di clienti: prima di leggerli, ricorda all'utente
  di verificare che sia consentito usare Claude su quel codice.

## 2. Mappa del progetto

Prima la forma, poi i dettagli. Per progetti grandi delega le ricerche ampie
al subagente integrato `Explore` (sola lettura) e tieni per te le conclusioni.

1. Stack e struttura: file di dipendenze (`package.json`, `requirements.txt`,
   `composer.json`, `pom.xml`…), cartelle principali, punti di ingresso.
2. Dove vivono i requisiti nel codice, in quest'ordine di affidabilità:
   - **test** (descrivono il comportamento voluto);
   - **schema dei dati**: migrazioni, modelli, regole Firestore, tipi;
   - **rotte e API** (endpoint, permessi per ruolo, validazioni);
   - **schermate** (pagine, menu, form, messaggi d'errore);
   - **lavori pianificati** e integrazioni (cron, code, webhook, email, pagamenti);
   - README, documentazione, commenti, cronologia git (`git log --oneline`).
3. Ruoli e permessi: dove si decide chi può fare cosa (middleware, regole,
   controlli nell'interfaccia).

## 3. Cosa estrarre

Riempi `docs/requisiti.md` con il modello consueto, scritto per un lettore non
tecnico, più la sezione `## Progetto di partenza` (§4):

- **Utenti e ruoli** con permessi reali (non solo quelli dichiarati).
- **Entità e stati**: campi essenziali, passaggi di stato e chi li fa.
- **Regole di business**: ogni calcolo, soglia, scadenza, arrotondamento,
  eccezione, con il riferimento `percorso/file:riga` da cui viene. Sono la
  parte più preziosa: cerca costanti, condizioni annidate, `if` con casi
  speciali, validazioni.
- **Funzionalità e schermate** per ruolo.
- **Documenti e stampe**, **integrazioni** (servizio, scopo, nome delle
  variabili di configurazione), **aspetto** (colori, logo, testi ricorrenti).
- **Fuori perimetro**: "Migrazione dei dati dal progetto di partenza", salvo
  diversa richiesta.

Descrivi il **comportamento**, non l'implementazione: "la scadenza è 30 giorni
dalla data di protocollo, esclusi i festivi" e non "la funzione addDays…".

## 4. Sezione `## Progetto di partenza`

```markdown
## Progetto di partenza
- Fonte: <percorso o repository> (commit <hash breve>, letto il <data>)
- Stack di partenza: <…> → stack nuovo: <profilo>

### Da decidere
| # | Cosa ho trovato | Dove | Proposta | Decisione |
|---|---|---|---|---|
| A1 | Funzione "esporta XML" senza collegamenti nel menu (codice morto?) | src/export/xml.ts | togliere | |
| A2 | Due calcoli diversi dell'IVA in carrello e fattura | cart.ts:88, invoice.ts:41 | unificare (quale?) | |
```

Metti in "Da decidere": codice morto o non raggiungibile, funzioni a metà,
regole che si contraddicono, permessi incoerenti, comportamenti che sembrano
bug, dipendenze abbandonate. Non decidere al posto dell'utente.

## 5. Revisione con l'utente

1. Mostra un riepilogo: numero di funzioni, ruoli, regole trovate, e la
   tabella "Da decidere".
2. Per ogni voce l'utente sceglie **tieni / togli / cambia**; scrivi la
   decisione nella tabella e aggiorna le sezioni interessate.
3. Ciò che non si capisce dal codice (perché esiste una regola, per chi è una
   funzione) va in **Domande aperte**: non si inventa.
4. Solo quando l'utente conferma i requisiti si passa a `/pianifica`.

## 6. Nel piano e nello sviluppo

(Vedi anche §7 per il rifacimento nello stesso repository.)

- Nelle Story che riscrivono una funzione esistente, aggiungi in "Note
  tecniche": `Riferimento: <percorso del progetto di partenza>/<file>` e le
  regole da rispettare.
- Il subagente di sviluppo può leggere quei file per non perdere casi
  particolari, ma scrive codice nuovo nello stack del profilo, con i suoi
  test. Copiare pezzi di codice solo se l'utente lo chiede e il codice è suo.
- Il revisore controlla che le regole elencate nei requisiti siano coperte
  dai criteri di accettazione e dai test.

## 7. Rifacimento nello stesso repository

Quando il progetto di partenza è questo stesso repository:

- **Pubblicazioni automatiche del vecchio progetto**: prima di cambiare
  `main`, cerca in `.github/workflows/` e nelle configurazioni dei servizi
  (Vercel, Netlify, Render, Firebase, Expo…) se ogni push su `main` pubblica
  da solo. Se sì, dillo all'utente: quei flussi vanno tolti o disattivati
  nella prima pull request, altrimenti il progetto a metà finirebbe online al
  posto di quello vecchio. Il sito o l'app vecchia resta online com'è finché
  l'utente non pubblica la nuova versione.
- **Prima pull request** (`setup-progetto`): toglie il vecchio codice da
  `main` (`git rm -r` di tutto tranne `README.md`, `LICENSE` e ciò che
  l'utente chiede di tenere), aggiunge la configurazione del kit
  (`.gitignore`, `docs/`, configurazioni del profilo) e i flussi vecchi
  disattivati. Nella descrizione: "Il codice precedente è nell'etichetta
  `partenza`". Mostra all'utente l'elenco di ciò che viene tolto prima del
  commit e aspetta il sì.
- **Correzioni urgenti al vecchio progetto** mentre il nuovo è in corso: si
  fanno su un ramo creato dall'etichetta (`git switch -c manutenzione partenza`)
  e si pubblicano come si faceva prima; non si uniscono a `main`.
- Il riferimento nelle Story è il percorso nella copia di consultazione
  (`../_partenza-<repo>/...`).
- A rifacimento pubblicato, la copia di consultazione si toglie con
  `git worktree remove ../_partenza-<repo>`; l'etichetta `partenza` resta
  nella cronologia.
