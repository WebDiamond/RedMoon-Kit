# Nucleo comune — Gestionali aziendali

<!-- Proposta di partenza per /nuovo-progetto quando il progetto è un
     gestionale (di qualunque settore). Non è l'intero docs/requisiti.md:
     sono le righe da proporre all'utente, sezione per sezione, che lui
     conferma, toglie o adatta. Lo strato verticale del settore (es. cantieri
     per l'edilizia, prenotazioni per un hotel) non è qui: si raccoglie
     parlando con l'utente e si aggiunge alle stesse sezioni. -->

## Utenti e ruoli (proposta di partenza)

| Ruolo | Può | Non può |
|---|---|---|
| Titolare/owner | Tutto, compresi fatturazione e utenti | — |
| Amministrazione | Clienti, fornitori, fatture, anagrafiche | Gestire gli utenti dell'azienda |
| Operatore | Creare e modificare i dati operativi del giorno per giorno | Fatturazione, anagrafiche critiche |
| Sola lettura | Consultare, esportare | Modificare |

Chiedi sempre: con quante persone viene usato, e se un'azienda cliente può
avere più utenti con ruoli diversi (multi-utente) o è pensato per una sola
persona.

## Entità comuni a quasi ogni gestionale

- **Cliente/Fornitore**: anagrafica, P.IVA/codice fiscale, contatti, indirizzi.
- **Prodotto/Servizio**: catalogo con prezzi (anche se il progetto non vende
  "prodotti" in senso stretto, c'è quasi sempre un listino di voci fatturabili).
- **Fattura/Documento**: numerazione progressiva per anno, stati
  (`bozza` → `emessa` → `pagata`/`scaduta`), collegata a cliente e righe.
- **Movimento** (contabile, di magazzino, o specifico del settore): mai
  cancellato fisicamente, solo con cancellazione logica — serve per
  ricostruire la storia in caso di controllo.

## Regole di business quasi sempre presenti

1. La numerazione dei documenti fiscali è progressiva e senza buchi
   all'interno dello stesso anno: va garantita lato backend, mai lasciata al
   frontend.
2. Un documento fiscale già emesso non si modifica: si annulla con una nota
   di credito o un documento collegato, non si cancella.
3. Ogni dato di business viene cancellato in modo logico (`deletedAt` o
   equivalente), non fisico: serve per audit e per non rompere i riferimenti
   di documenti già emessi.
4. Chi ha creato/modificato un dato (utente e data/ora) va sempre tracciato.

## Documenti e stampe (proposta di partenza)

- Da produrre: fattura, eventualmente preventivo e nota di credito, in un
  formato stampabile (PDF).
- Da chiedere all'utente: serve anche l'invio automatico via email al
  cliente, o basta la generazione?

## Aspetti legali e di conformità (obbligatori in Italia, non facoltativi)

- **Fatturazione elettronica**: in Italia la fattura verso aziende e partite
  IVA deve passare dal Sistema di Interscambio (SDI) in formato XML. Se il
  progetto emette fatture, questo non è una funzionalità opzionale: va
  chiesto all'utente come intende gestirla (integrazione con un servizio di
  fatturazione elettronica esistente — più semplice e quasi sempre la scelta
  giusta per un primo rilascio — oppure generazione e invio diretti, molto
  più complessi).
- **Conservazione sostitutiva**: i documenti fiscali vanno conservati a norma
  per 10 anni. Se il progetto non delega questo a un servizio esterno di
  fatturazione, segnalalo come rischio da chiarire con l'utente, non da
  implementare alla leggera.
- **GDPR**: trattamento dei dati di clienti/fornitori (e dei dipendenti, se
  il gestionale gestisce anche il personale) — base giuridica, finalità,
  tempi di conservazione. Riga minima da avere sempre in
  "Aspetti legali e di conformità" di `docs/requisiti.md`.

## Domande da fare sempre, prima di considerare completi i requisiti

- Il cliente finale emette davvero fatture da questo gestionale, o tiene la
  fatturazione altrove (es. con il commercialista) e qui serve solo gestire
  l'operatività?
- C'è un gestionale precedente da cui importare dati (clienti, anagrafiche,
  storico)? Se sì, è un caso per la skill `requisiti-da-codice`.
- Più aziende/sedi usano lo stesso gestionale (multi-tenant), o è per una
  sola azienda?
