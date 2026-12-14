---
name: pianifica
description: Trasforma docs/requisiti.md in un piano di Story con il subagente pianificatore, lo fa approvare all'utente e solo dopo lo scrive in docs/piano.md, la lavagna del progetto. Usala quando l'utente chiede di pianificare, dividere in attività o creare i task.
---

# Pianifica

1. Controlla che la scheda di `CLAUDE.md` sia completa (altrimenti
   `/nuovo-progetto`) e che `docs/requisiti.md` non sia vuoto.
2. Delega al subagente **pianificatore**: passagli il profilo di stack attivo,
   il percorso dei requisiti e lo stato di `docs/piano.md`.
3. Mostra all'utente **la tabella del piano** e le domande. Non incollare il
   testo completo di ogni Story se non lo chiede: offrilo.
4. Aspetta l'approvazione. L'utente può togliere, unire, cambiare priorità:
   aggiorna il piano finché non dice ok. Le risposte alle domande che cambiano
   i requisiti vanno anche in `docs/requisiti.md`.
5. Dopo l'ok:
   - `docs/piano.md`: una sezione per il piano ("Piano 1 — <data>", poi
     "Aggiornamento requisiti — <data>"), con la tabella (riferimento S1, S2…
     continuando la numerazione, titolo, competenza, priorità, dipendenze,
     stato `Da fare`) e sotto, in "Dettaglio delle Story", il testo completo
     di ogni Story con i criteri di accettazione;
   - commit di `docs/piano.md` (e dei requisiti se cambiati) su un ramo
     `piano-<data>` con pull request, oppure insieme alla prima Story se
     l'utente preferisce.
6. Chiudi con: numero di Story create, la prima che verrà sviluppata e il
   comando per partire (`/prossima`).
