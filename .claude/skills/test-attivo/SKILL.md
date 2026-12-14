---
name: test-attivo
description: Test di sicurezza attivo in blackbox contro un indirizzo pubblico già online (anche in produzione) - intestazioni, certificato, percorsi esposti, iniezione riflessa, limiti di frequenza. Solo su richiesta esplicita, con conferma dell'indirizzo a ogni lancio. Non si avvia da solo.
disable-model-invocation: true
argument-hint: "<indirizzo> [rapido | standard | approfondito]"
---

> Se esiste `.claude/skills/progetto/SKILL.md`, leggila prima di iniziare.

# Test attivo (blackbox)

Indirizzo e profilo richiesti: $ARGUMENTS

## Cosa fa e cosa no

Manda **davvero** richieste HTTP verso un indirizzo pubblico — anche di
produzione — per vedere come risponde da fuori: non legge il codice (per
quello c'è `/audit-sicurezza`), guarda solo quello che un visitatore
qualunque vedrebbe. Resta sulla superficie **pubblica e anonima**: nessun
account di test, nessun login, nessun bypass di autorizzazione tra utenti
(non c'è nessuno da impersonare). Nessuna richiesta che scrive dati veri:
solo `GET`, `HEAD`, `OPTIONS`.

Non è un pen-test completo. Se in futuro serve testare anche dietro
login o con scritture reali, è un lavoro diverso, con un perimetro a
parte e account dedicati — qui non si fa.

## Prima di qualunque richiesta: conferma, sempre

Anche se è lo stesso indirizzo dell'ultima volta, anche nella stessa
sessione: chiedi all'utente di confermare esplicitamente **l'indirizzo
esatto** e che vuole procedere **adesso**. Senza quella conferma non lanci
nulla. Se l'indirizzo è di produzione (ha utenti o dati reali), dillo
chiaramente nella domanda: "è l'indirizzo di produzione con utenti veri,
confermi?".

## Come mandi le richieste

**Solo** tramite
`.claude/skills/test-attivo/guardia-richieste.mjs` (mai `curl`, `wget`, o
un client HTTP scritto al volo: lo script impone da codice i limiti qui
sotto, non bastano le buone intenzioni nel prompt):

```
node .claude/skills/test-attivo/guardia-richieste.mjs init <host> sicurezza/run-<data>-<N> [budget]
node .claude/skills/test-attivo/guardia-richieste.mjs get <url> sicurezza/run-<data>-<N> [GET|HEAD|OPTIONS]
node .claude/skills/test-attivo/guardia-richieste.mjs certificato <host> sicurezza/run-<data>-<N>
```

`init` fissa l'host consentito per questo run (un host diverso = un nuovo
`init` = una nuova conferma dell'utente) e il budget di richieste
(predefinito 20, mai oltre 100). Lo script rifiuta da solo: un host diverso
da quello confermato, un metodo diverso da `GET`/`HEAD`/`OPTIONS`, e
qualunque richiesta oltre il budget. Ogni richiesta ha una pausa minima di
1,5 secondi dalla precedente e viene registrata in
`sicurezza/run-.../richieste.log`.

## Profili

- **rapido**: solo intestazioni + certificato sulla pagina principale
  (budget 5).
- **standard** (predefinito): intestazioni, certificato, percorsi noti,
  cookie, CORS/metodi, una verifica di iniezione riflessa se c'è un
  parametro pubblico ovvio (budget 20).
- **approfondito**: come `standard`, più i percorsi sensibili elencati
  sotto e un controllo di limiti di frequenza su una rotta pubblica
  (budget 40).

## Cosa controlla (in quest'ordine, fermandoti prima se il budget finisce)

1. **Pagina principale**: `get <url>/` — intestazioni di sicurezza presenti
   o assenti (`Strict-Transport-Security`, `Content-Security-Policy`,
   `X-Content-Type-Options`, `X-Frame-Options` o `frame-ancestors`,
   `Referrer-Policy`, `Permissions-Policy`), banner del server nelle
   intestazioni, cookie impostati e relativi flag (`Secure`, `HttpOnly`,
   `SameSite`).
2. **Certificato**: `certificato <host>` — validità e scadenza.
3. **Percorsi noti** (profilo `standard`/`approfondito`): `get` su
   `/robots.txt`, `/.well-known/security.txt`, e — solo in
   `approfondito` — `/.env`, `/.git/config`, `/admin`, `/.git/HEAD`: ti
   aspetti un 404, un 200 è una scoperta.
4. **Metodi ed errori**: `get <url>/ OPTIONS` per vedere i metodi
   dichiarati; se nella fase 1 un errore ha restituito uno stack trace o
   una versione di libreria, annotalo.
5. **Iniezione riflessa** (solo se c'è un parametro pubblico ovvio, es.
   `?q=`, `?search=`): manda un marcatore innocuo e unico (es.
   `AUDIT-<run>-marcatore`) e controlla se torna indietro non filtrato nella
   risposta. Mai payload che eseguono qualcosa, solo marcatori che
   dimostrano la mancanza di filtro.
6. **Limiti di frequenza** (solo `approfondito`): poche richieste
   ravvicinate (comunque dentro la pausa minima dello script) su una rotta
   pubblica per vedere se compare un `429` o un blocco; se non c'è,
   annotalo come scoperta di gravità bassa/media secondo il contesto, non
   come conferma di un attacco riuscito.

## Dopo le richieste

Ogni anomalia trovata è un candidato: passa dalla stessa verifica indipendente
di `/audit-sicurezza` (subagente `verificatore-sicurezza`, che rilancia la
stessa richiesta tramite `guardia-richieste.mjs` per confermarla) prima di
finire in `scoperte.json` con `"fonte": "blackbox"` (stesso schema di
`/audit-sicurezza`, validato con
`node .claude/skills/audit-sicurezza/valida-scoperte.mjs`). Il report finale
è lo stesso `REPORT.md` del run, in una sezione a parte "Test attivo
(blackbox)" — se il progetto ha già un run di `/audit-sicurezza` aperto per
la stessa data, usa la stessa cartella invece di aprirne un'altra.

## Se qualcosa sembra bloccare il test (WAF, rate limit, captcha)

È un segnale positivo (significa che una protezione c'è), non un errore da
aggirare: annotalo come osservazione informativa e fermati su quel
controllo, non cercare un modo per superarlo.
