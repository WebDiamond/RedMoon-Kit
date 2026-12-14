---
name: planning
description: Regole per trasformare requisiti funzionali (o le loro modifiche) in Story piccole e verificabili - competenze ammesse dal profilo di stack, fondamenta prima, dimensione, priorità, criteri di accettazione Dato/Quando/Allora, dipendenze senza cicli, formato del piano. Usala per /pianifica e /aggiorna-requisiti.
---

# Pianificazione

## 1. Formato del piano

Prima una tabella, poi il testo di ogni Story:

| Rif | Story | Competenza | Priorità | Peso | Dipende da |
|---|---|---|---|---|---|
| S1 | Scheletro del backend con /api/health | backend | Highest | 2 | — |
| S2 | Accesso con email e password | backend | High | 3 | S1 |

- **Rif**: S1, S2…, numerazione unica per tutto il progetto (un nuovo piano
  continua dall'ultima): è la chiave usata in rami, commit e pull request.
- **Story**: verbo + oggetto, massimo 80 caratteri.
- **Competenza**: una sola, tra quelle del profilo di stack: `backend`,
  `frontend`, `mobile`, `agente`; nel profilo gioco `backend`, `gioco`,
  `asset`. Mai due competenze nella stessa Story.
- **Priorità**: Highest (fondamenta), High (nucleo), Medium, Low (rifiniture).
- **Peso**: 1, 2, 3 o 5. Mai 8 o più: se serve di più, dividi.

Testo di ogni Story:

```
S2 — Accesso con email e password (backend)
Contesto: <perché serve, quale requisito copre>
Criteri di accettazione:
1. Dato <situazione>, quando <azione>, allora <risultato verificabile>.
2. ...
Note tecniche: <solo se servono: file, skill, vincoli>
Riferimento: <solo se c'è un progetto di partenza: percorso/file da consultare>
```

In fondo: **Domande per l'utente** e **Fuori dal codice** (testi, grafica,
account da creare, decisioni di prodotto).

## 2. Come dividere

- **Fondamenta prima**: se il repository è vuoto, le prime Story creano gli
  scheletri previsti dal profilo (backend, frontend e/o mobile) con lint,
  test, build e avvio senza configurazione. Priorità Highest.
- **Fette verticali**: ogni Story produce qualcosa di verificabile. Una
  funzione che tocca dati e interfaccia diventa una Story backend e una (o
  due, web e mobile) di interfaccia che dipendono dalla prima.
- **Sicurezza dentro le Story**: regole Firestore o policy RLS si scrivono
  nella stessa Story che crea i dati, non dopo.
- **Agente nell'applicazione** (profili "+ agente"): prima il registro delle
  esecuzioni e il modello dei dati, poi una sola capacità alla volta (per
  esempio: raccolta da una fonte, poi analisi, poi una seconda fonte), infine
  la schermata che mostra esiti ed errori.
- **Test end-to-end**: per i percorsi critici dell'interfaccia web (accesso,
  operazione principale, pagamenti) prevedi una Story `frontend` di test
  end-to-end con Playwright, dopo le Story che costruiscono quel percorso; la
  sviluppa il subagente `e2e-runner` (skill `e2e-testing`).
- **Gioco** (profilo `gioco-firebase-steam`): prima la guida di stile
  (`asset`: `assets-src/STILE.md` con palette, vista, dimensioni, contorni, e
  un asset campione da approvare), poi lo scheletro giocabile con segnaposto
  (`gioco`), poi una meccanica alla volta; ogni asset è una Story `asset`
  separata da cui dipende la Story `gioco` che lo usa (il gioco può partire
  coi segnaposto). L'involucro Steam e l'accesso Steam arrivano dopo il primo
  ciclo di gioco completo.
- **Massimo 20 Story per piano**. Se servono di più, pianifica la prima
  versione utilizzabile e scrivi il resto in "Prossimi passi".
- **Dipendenze senza cicli**.

## 3. Criteri di accettazione

Da 2 a 5 per Story, ognuno verificabile da un test automatico o da un
controllo preciso nell'anteprima. Niente criteri vaghi ("funziona bene",
"è veloce"): numeri, testi, stati.

## 4. Modifiche ai requisiti

Ricevi solo le righe aggiunte e tolte. Per ogni riga tolta: Story che rimuove
interfaccia e logica **senza cancellare dati esistenti**; se servirebbe
cancellare dati, scrivilo nelle domande per l'utente.
