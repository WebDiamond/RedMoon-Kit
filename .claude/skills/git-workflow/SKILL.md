---
name: git-workflow
description: Convenzioni Git e GitHub del kit - struttura del monorepo, perimetro di ogni competenza, nomi dei rami, messaggi di commit, pull request con gh, unione. Usala ogni volta che crei un ramo, fai commit, apri o unisci una pull request.
---

# Flusso Git

## 1. Struttura del repository

```
/
├── app/
│   ├── frontend/     # React + Vite + TypeScript          (profili web e web+mobile)
│   ├── mobile/       # Expo + Expo Router + TypeScript    (profili mobile e web+mobile)
│   └── backend/      # Cloud Functions oppure Express      (tutti i profili)
│       └── src/agent/   # agente AI nell'applicazione      (profili "+ agente")
├── supabase/         # config.toml, migrations/, seed.sql  (stack Express + Supabase)
├── firestore.rules, firestore.indexes.json, storage.rules  (stack Firebase)
├── firebase.json, .firebaserc                              (stack Firebase, li crea /nuovo-progetto)
├── docs/requisiti.md, docs/piano.md
├── stacks/           # profili di stack del kit          ┐
├── CLAUDE.md, .mcp.json, .claude/, NOTICE.md              ├ KIT: solo locale, in .gitignore
└── scripts/env-supabase-locale.mjs                        ┘
```

**Il kit resta sul PC dell'utente.** `CLAUDE.md`, `.claude/`, `.mcp.json`,
`stacks/`, `NOTICE.md` e `scripts/env-supabase-locale.mjs` sono esclusi con
`.gitignore` e non vanno mai in un commit, né con `git add -f`: l'hook
`guard-git` blocca il commit se ne trova in stage. Nel repository vanno il
codice, `docs/`, le configurazioni del progetto, `.github/` e, nel profilo
gioco, `scripts/asset/` (serve alla verifica automatica).

## 2. Perimetri

| Competenza | Può modificare |
|---|---|
| backend | `app/backend/**`; Firebase: `firestore.rules`, `firestore.indexes.json`, `storage.rules`; Supabase: `supabase/**` |
| frontend | `app/frontend/**` (test end-to-end in `app/frontend/e2e/**`, subagente `e2e-runner`) |
| mobile | `app/mobile/**` |
| agente | `app/backend/src/agent/**` e i suoi test; schema dati dell'agente (regole/indici o migrazioni) |
| sessione principale | `docs/**`, `CLAUDE.md` (solo locale), file di configurazione alla radice, `.github/**` |

`stacks/` e `.claude/` si cambiano solo se l'utente lo chiede.

## 3. Rami e commit

- Ramo per Story: `<CHIAVE>-<descrizione-breve>`, dove la chiave è il
  riferimento di `docs/piano.md` (es. `S12-elenco-clienti`), creato da `main`
  aggiornato: `git switch main && git pull && git switch -c S12-elenco-clienti`.
- Commit piccoli e coerenti: `S12: elenco clienti con ricerca`.
- Mai commit di `node_modules`, `dist`, `.env`, file di segreti, file generati
  non necessari. Controlla `.gitignore` alla prima Story.

## 4. Pull request

```bash
git push -u origin S12-elenco-clienti
gh pr create --base main --title "S12: elenco clienti con ricerca" --body-file <file temporaneo>
```

Corpo della pull request:

```
Story: S12 (docs/piano.md)
Cosa cambia: <2-4 righe>
Criteri di accettazione:
- [x] <criterio> — <test che lo copre>
Come provarlo: <comandi o schermate>
Revisione: APPROVATA (revisore), <data>
```

## 5. Controlli automatici

Gli hook del kit (`.claude/hooks/guard-git.mjs`) bloccano commit su `main`,
push forzati (ammesso solo `--force-with-lease` su un ramo di lavoro) e commit
con file `.env`, chiavi o token. Se un commit viene bloccato, togli il file
dallo stage o la chiave dal codice: non aggirare il controllo.

## 6. Unione

- Solo dopo revisione APPROVATA e conferma dell'utente (o regola "automatica"
  nella scheda di `CLAUDE.md`).
- `gh pr merge <numero> --squash --delete-branch`, poi `git switch main && git pull`.
- Se `main` è avanzato nel frattempo: `git rebase main` sul ramo, test di
  nuovo, poi unione. Mai `--force` su `main`.
