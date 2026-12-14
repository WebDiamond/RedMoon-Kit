---
name: impara
description: Fa crescere la copia locale del kit di questo progetto - rilegge il lavoro recente (correzioni dell'utente, problemi risolti, regole emerse, esiti delle revisioni), propone cosa salvare e dove, e dopo il sì dell'utente aggiorna le Decisioni di CLAUDE.md, le skill esistenti o ne crea di nuove. Usala quando l'utente scrive /impara, "ricordati questo", "salvalo nel kit".
disable-model-invocation: true
argument-hint: "[cosa ricordare, facoltativo]"
---

# Impara dal lavoro fatto

Cosa ricordare (se l'utente l'ha indicato): $ARGUMENTS

Claude non ricorda nulla tra una sessione e l'altra: il progetto "impara" solo
se ciò che è emerso viene scritto nei file del kit. Questi file restano solo
su questo PC (esclusi con `.gitignore`): non si committano.

## 1. Raccogli

Guarda il lavoro dall'ultima volta che è stato usato `/impara` (data in fondo
a `.claude/skills/progetto/SKILL.md`, se esiste), o comunque della sessione:

- **correzioni dell'utente**: "no, fallo così", "non usare X", stile o tono
  rifiutati, scelte cambiate;
- **problemi risolti** che hanno richiesto più tentativi: causa e soluzione
  (comando giusto su Windows, configurazione, versione di una libreria);
- **esiti delle revisioni** ripetuti: lo stesso errore segnalato in più pull
  request;
- **regole del dominio** emerse (calcoli, stati, eccezioni, terminologia del
  cliente) e convenzioni nate nel progetto (nomi, struttura, stile grafico);
- **passi che l'utente ha fatto a mano** e che la prossima volta vanno
  spiegati meglio o in un altro ordine;
- ciò che l'utente ha indicato negli argomenti.

`git log --since=<data>`, `docs/piano.md`, le pull request recenti
(`gh pr list --state merged --limit 10`) e i commenti di revisione aiutano a
ricostruire.

## 2. Scegli dove va ogni lezione

| Tipo | Dove |
|---|---|
| Scelta presa con l'utente (servizio, convenzione, priorità) | `CLAUDE.md`, sezione "Decisioni", una riga con data |
| Regola del dominio o convenzione di questo progetto | `.claude/skills/progetto/SKILL.md` (la crea la prima `/impara`, modello in §4) |
| Correzione o integrazione a una skill esistente (es. un passo di `firebase-release` che su questo PC va fatto diversamente) | quella skill, in fondo, sezione `## Note da questo progetto` |
| Procedura nuova e ripetibile (più passi, usata più volte) | nuova skill `.claude/skills/<nome>/SKILL.md` |
| Errore che un revisore deve cercare sempre | `.claude/skills/pr-review/SKILL.md`, `## Note da questo progetto` |
| Requisito minimo comune a tutta una categoria di progetti, non solo a questo (es. "ogni gestionale ha fatturazione elettronica e cancellazione logica") | `requisiti-base/<categoria>.md` (nuovo file, o aggiunta a uno esistente — mai lo strato verticale di questo cliente, solo il nucleo comune) |

Non va salvato: ciò che si ricava leggendo il codice, lo stato di una singola
Story, cose valide una volta sola, opinioni non confermate dall'utente.

## 3. Proponi, poi scrivi

1. Mostra all'utente l'elenco: per ogni lezione una riga ("cosa" → "dove").
   Massimo 8 voci; se sono di più, tieni le più utili.
2. Aspetta il suo sì (può togliere o correggere voci). Senza sì non scrivere.
3. Scrivi:
   - frasi brevi e operative ("Usa X perché Y"), con l'esempio minimo che serve;
   - aggiorna una voce esistente invece di aggiungerne una simile; se una
     nuova lezione contraddice una vecchia, sostituiscila;
   - nelle skill prese da altri progetti (ECC, in inglese) non riscrivere il
     testo originale: aggiungi solo la sezione `## Note da questo progetto`;
   - una skill nuova ha il frontmatter con `name` (uguale alla cartella,
     minuscole e trattini) e una `description` che dice quando usarla;
   - mai segreti, chiavi, password, dati personali di persone reali.
4. In fondo a `.claude/skills/progetto/SKILL.md` aggiorna la riga
   `Ultimo /impara: <data>`.
5. Riassumi in poche righe cosa è stato salvato e dove.

Tieni le skill compatte: se `progetto/SKILL.md` supera circa 300 righe,
raggruppa e accorcia le voci simili (chiedendo all'utente se qualcosa si può
togliere).

## 4. Modello di `.claude/skills/progetto/SKILL.md`

```markdown
---
name: progetto
description: Regole del dominio, convenzioni e lezioni di questo progetto (<nome>), raccolte con /impara. Leggila prima di pianificare, sviluppare o revisionare qualsiasi Story del progetto.
---

# Progetto <nome>: regole e lezioni

## Dominio
- …

## Convenzioni
- …

## Lezioni (problemi risolti)
- <data> <CHIAVE>: problema → soluzione

Ultimo /impara: <data>
```

## 5. Portare una lezione nel modello del kit

Se una lezione vale per qualsiasi progetto (non solo per questo), segnalalo
all'utente nel riepilogo. Riportarla nel modello `D:\Claude\redmoon-kit` si
fa solo se l'utente lo chiede esplicitamente, modificando lì la stessa skill
(o lo stesso file in `requisiti-base/`) e togliendo ogni riferimento a questo
progetto o a questo cliente.
