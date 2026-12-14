# Libreria dei requisiti minimi

Una categoria di applicazioni (gestionale, e-commerce, prenotazioni…) ha
quasi sempre un **nucleo comune** di requisiti, indipendente dal settore del
cliente: ruoli, entità ed eventi tipici del tipo di pratica. Questa cartella
raccoglie quel nucleo, un file per categoria, perché `/nuovo-progetto` non
debba ricostruirlo da zero ogni volta — resta comunque una **proposta da
confermare e personalizzare** con l'utente, mai scritta in `docs/requisiti.md`
senza il suo sì.

Resta solo su questo PC, come il resto del kit (`.gitignore`): non si
committa nel repository del progetto.

## Come si usa

`/nuovo-progetto`, al passo "Requisiti": se l'utente descrive il progetto
come appartenente a una di queste categorie, mostragli il file
corrispondente come punto di partenza — da adattare insieme a lui, aggiungendo
lo strato verticale del suo settore (quello non è mai qui dentro: cambia da
cliente a cliente e si scopre parlandoci) — invece di partire dal modello
vuoto di `docs/requisiti.md`.

## Categorie disponibili

| File | Categoria |
|---|---|
| `gestionale.md` | Gestionali aziendali (clienti, fatturazione, anagrafiche, commesse) |

## Come cresce

Una nuova categoria, o una correzione a una esistente, si aggiunge solo con
`/impara` e il sì esplicito dell'utente — mai scritta da sola durante un
progetto. Non è un elenco completo: contiene solo ciò che si è visto
davvero necessario in un progetto reale.
