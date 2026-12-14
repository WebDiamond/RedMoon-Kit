---
name: aggiorna-requisiti
description: Gestisce un cambiamento dei requisiti (funzioni aggiunte, cambiate o tolte, oppure cambio di profilo) pianificando solo le differenze, con approvazione dell'utente prima di toccare il piano e senza cancellare dati. Usala quando l'utente vuole aggiungere, modificare o togliere funzionalità.
---

# Aggiorna i requisiti

1. Applica la modifica a `docs/requisiti.md` (dal testo dell'utente, da un
   nuovo file, da un progetto di partenza con la skill `requisiti-da-codice`,
   o dal nucleo comune di una categoria in `requisiti-base/` se la modifica
   introduce funzioni tipiche di quella categoria non ancora coperte — per
   esempio "aggiungi le funzioni di fatturazione del vecchio gestionale")
   e mostra le differenze: `git diff docs/requisiti.md`.
2. Se cambia il profilo (es. si aggiunge l'app mobile o l'agente), aggiorna la
   scheda e l'import `@stacks/…` in `CLAUDE.md`.
3. Delega al **pianificatore** con le sole righe aggiunte e tolte, lo stato
   di `docs/piano.md` e il profilo.
4. Mostra il piano delle modifiche; per ogni funzione tolta, di' cosa succede
   ai dati esistenti. Aspetta l'ok.
5. Dopo l'ok: nuova sezione "Aggiornamento requisiti — <data>" in
   `docs/piano.md` con le sue Story (numerazione che continua), commit con
   pull request.
