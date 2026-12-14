---
name: prossima
description: Sviluppa la prossima Story del piano (o quella indicata) dall'inizio alla pull request - scelta, ramo, subagente della competenza, test, revisione, pull request, docs/piano.md aggiornato - e chiede all'utente se unire. Usala quando l'utente dice di andare avanti, sviluppare, fare la prossima o una Story precisa.
argument-hint: "[Story, es. S12]"
---

# Prossima Story

Story richiesta: $ARGUMENTS (se vuoto, scegli tu).

1. **Scelta**: la Story indicata, oppure in `docs/piano.md` la prima
   `Da fare` con priorità più alta e tutte le dipendenze `Fatta`. Se nessuna
   è pronta, spiega cosa la blocca.
2. **Preparazione**: `git switch main && git pull`, ramo
   `<CHIAVE>-<descrizione>` (es. `S12-elenco-clienti`); stato `In corso`
   in `docs/piano.md`.
3. **Sviluppo**: delega al subagente della competenza (`backend`,
   `frontend`, `mobile`, `agente-ai`; nel profilo gioco `gioco` e, per la
   competenza `asset`, `artista-2d`, che ha bisogno di Blender aperto con il
   server MCP: ricordalo all'utente prima di lanciarlo; per le Story di test
   end-to-end `e2e-runner`) passandogli chiave, testo, criteri di accettazione, ramo e
   profilo. Se torna con domande o limiti, risolvi con l'utente prima di
   proseguire.
4. **Revisione**: lancia **in parallelo** il subagente **revisore** e i
   revisori specializzati che servono, scelti dai file cambiati
   (`git diff --name-only main...HEAD`) secondo la tabella della skill
   `pr-review` (§5). Unisci gli esiti: un solo bloccante, da qualunque
   revisore, rende la Story `DA CORREGGERE`. Ripassa i bloccanti al subagente
   di sviluppo; al secondo giro negativo fermati e chiedi all'utente.
5. **Pull request**: push e `gh pr create` (formato in `git-workflow`); in
   `docs/piano.md` stato `In revisione` e link della pull request.
6. **All'utente**: cosa è stato fatto in 3-5 righe, come provarlo
   (`/anteprima`), esito della revisione, link della pull request, e la
   domanda "la unisco?" (salvo regola diversa nella scheda).
7. **Dopo l'ok**: `gh pr merge --squash --delete-branch`, `main` aggiornato,
   `docs/piano.md` → `Fatta`. Proponi la Story successiva.
   Se durante la Story l'utente ti ha corretto, la revisione ha richiesto un
   secondo giro o un problema ha richiesto più tentativi, proponi anche
   `/impara` in una riga.

Una Story alla volta. Se l'utente chiede di farne più di una di fila, ripeti
il ciclo chiedendo l'unione tra una e l'altra, salvo che dica di unire da solo.
