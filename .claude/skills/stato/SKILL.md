---
name: stato
description: Riassume a che punto è il progetto - Story fatte, in corso, bloccate e prossime, pull request aperte, ultimo rilascio, domande in sospeso - da docs/piano.md, Git e GitHub. Usala quando l'utente chiede a che punto siamo, cosa manca, cosa è successo.
---

# Stato del progetto

Raccogli (senza modificare nulla):
- `docs/piano.md`;
- `git status`, `git log --oneline -10 main`, `gh pr list`;

Rispondi con:
1. Una frase di sintesi (es. "7 Story su 15 fatte, 1 in revisione").
2. Tabella breve: In corso / In revisione / Bloccate / Prossime 3.
3. Differenze tra `docs/piano.md` e GitHub (es. Story `In revisione` la cui
   pull request è già unita o chiusa): correggi il piano e dillo.
4. Domande in sospeso per l'utente.
5. Il passo consigliato.
