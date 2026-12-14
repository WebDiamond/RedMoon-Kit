---
name: nuovo-progetto
description: Avvia un progetto con il kit - sceglie uno dei 13 profili di stack (12 per applicazioni più il gioco 2D per web e Steam), collega il repository GitHub, esclude il kit dal repository con .gitignore, compila la scheda in CLAUDE.md (solo locale), prepara docs/requisiti.md e docs/piano.md e la configurazione di base, con una pull request iniziale. Usala quando l'utente vuole iniziare un progetto o quando la scheda di CLAUDE.md ha ancora campi "da definire".
argument-hint: "[profilo] [repository]"
---

# Nuovo progetto

Argomenti eventuali: $ARGUMENTS

## 1. Raccogli i dati (chiedi solo ciò che manca)

1. **Profilo di stack**: mostra la tabella di `stacks/README.md` e fai
   scegliere con tre domande semplici se l'utente non sa il nome:
   è un gioco (allora `gioco-firebase-steam`)? Altrimenti: web, mobile o
   entrambe? Firebase oppure Express + Supabase? Serve un agente AI dentro
   l'applicazione (che raccoglie, analizza, propone)?
2. **Nome** del progetto.
3. **Repository GitHub**: deve essere quello della cartella corrente.
   Controlla `git remote get-url origin` e `gh repo view --json nameWithOwner,visibility`.
   Se non c'è un repository o il remoto è diverso, fermati e spiega come fare
   (GUIDA.md, passo 4). Se il repository contiene già codice (oltre a README,
   LICENSE e file del kit), chiedi: è un **rifacimento da zero** di questo
   progetto? Se sì, i requisiti si ricavano da questo codice e la prima pull
   request toglie il vecchio codice (skill `requisiti-da-codice`, §1 e §7).
   Se no, fermati: il kit è pensato per progetti nuovi o rifatti da zero.
4. **Requisiti**: se `docs/requisiti.md` esiste ed è compilato, leggilo; se
   l'utente ha un file (.md, .txt, .pdf) chiedi il percorso e copialo lì
   (dal PDF estrai il testo); se indica un **progetto di partenza** (cartella
   o repository con codice esistente), segui la skill `requisiti-da-codice`;
   altrimenti costruiscilo con lui partendo dal modello in `docs/requisiti.md`.
   Prima di partire dal modello vuoto, chiedi in una frase a che categoria
   appartiene il progetto (es. "è un gestionale?") e controlla se esiste
   `requisiti-base/<categoria>.md` (elenco in `requisiti-base/README.md`): se
   sì, mostraglielo come punto di partenza da confermare e adattare — non
   sostituisce la raccolta dei requisiti con lui, la velocizza solo sul
   nucleo comune della categoria. Lo strato verticale del suo settore si
   raccoglie comunque parlandoci, non è nel file di base.

## 2. Scrivi la configurazione

**Prima di tutto, `.gitignore`** (alla radice; crealo o aggiungi le righe
mancanti senza togliere quelle che ci sono): il kit resta solo su questo PC.

```
# Kit redmoon: resta solo su questo PC
/CLAUDE.md
/CLAUDE.local.md
/.claude/
/.mcp.json
/stacks/
/requisiti-base/
/NOTICE.md
/scripts/env-supabase-locale.mjs

# Progetto
node_modules/
dist/
build/
coverage/
.expo/
.env
.env.*
!.env.example
*.local
.secret.local
.emulator-data/
supabase/.temp/
secrets/
*.log
```

Controlla con `git status --short` che nessun file del kit compaia; se il
repository li conteneva già, toglili dall'indice con `git rm -r --cached`
(restano sul disco) e dillo all'utente.

**In locale** (nessun commit): `CLAUDE.md`, compila la tabella "Progetto" e
sostituisci la riga `nessuno` sotto "Profilo di stack attivo" con
`@stacks/<profilo>.md`. Profilo gioco: aggiungi a `.mcp.json` il server
`blender` come nel profilo e ricorda all'utente di riavviare Claude Code
perché venga caricato; controlla con lui che `uv` e Blender siano installati
e che l'addon *MCP for Blender* sia attivo (guida, sezione 2).

**Su un ramo `setup-progetto`**, nel repository:

- `.gitignore` come sopra.
- `docs/requisiti.md` e `docs/piano.md` (modello già presente: lascia le
  tabelle vuote, il piano lo fa `/pianifica`).
- Stack Firebase: `firebase.json` e `.firebaserc` come da profilo
  (progetto `demo-<nome>` finché l'utente non ne indica uno reale).
- Stack Express + Supabase: `npx supabase init`.
- Profilo gioco: `.gitattributes` e le righe di `.gitignore` per Git LFS e
  gli asset (profilo, "Repository"); `scripts/asset/` resta nel repository.
- Rifacimento nello stesso repository: rimozione del vecchio codice e dei
  flussi di pubblicazione automatica, come in `requisiti-da-codice` §7
  (elenco mostrato all'utente prima del commit).
- **Non** creare ancora le app (`app/…`): sono le Story di fondazione del piano.

Commit `Configurazione del progetto (<profilo>)`, push, pull request con
`gh pr create`, poi chiedi all'utente se unirla.

## 3. Chiudi

Riassumi in poche righe: profilo, repository, cosa contiene la pull
request (senza file del kit), e proponi il passo successivo: `/pianifica`.
