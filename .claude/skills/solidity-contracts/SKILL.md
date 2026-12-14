---
name: solidity-contracts
description: >
  Sviluppo di smart contract Solidity nel progetto (cartella contracts/)
  con Foundry e OpenZeppelin: versione del compilatore, struttura, pattern di
  sicurezza (reentrancy, controllo accessi, pull payments, errori custom),
  test unitari/fuzz/invarianti, Slither, esportazione di ABI e indirizzi per
  frontend e backend, script di deploy eseguiti SOLO dall'umano, esempio di
  contratto escrow on-chain. Usala per qualsiasi task con competenza contracts.
---

# Smart contract Solidity (Foundry)

## 0. Regole non negoziabili

- **Mai chiavi private** nel repository, nei test, nei log o nei comandi.
  Niente `--private-key`, `cast send`, `cast wallet`, `forge script --broadcast`:
  sono bloccati dal sistema.
- **Gli agenti non pubblicano contratti.** Scrivono contratti, test e lo
  script di deploy; il deploy lo esegue l'umano, prima su testnet, e solo dopo un
  audit su mainnet.
- Un contratto pubblicato è **immutabile** e può custodire denaro reale:
  ogni bug è potenzialmente una perdita definitiva. Nel dubbio, la scelta più
  semplice e più restrittiva.
- Aspetti legali (MiCA per servizi su cripto-attività, antiriciclaggio, fisco)
  vanno in `notesForHuman`: non sono decisioni degli agenti.

## 1. Versioni e struttura

- **Compilatore:** versione fissa **≥ 0.8.34** (le versioni 0.8.28–0.8.33
  hanno un bug noto nella pipeline IR). Usa l'ultima stabile disponibile e
  fissala in `foundry.toml`; niente `pragma ^`: `pragma solidity 0.8.37;`.
- **OpenZeppelin Contracts 5.x**, installato a una **versione con tag**
  (release auditata), mai dal branch `master`:
  `forge install OpenZeppelin/openzeppelin-contracts@v5.6.1`.

```
contracts/
├── foundry.toml
├── remappings.txt          # @openzeppelin/contracts/=lib/openzeppelin-contracts/contracts/
├── src/                    # contratti
├── test/                   # *.t.sol: unitari, fuzz, invarianti
├── script/Deploy.s.sol     # eseguito SOLO dall'umano
├── deployments/            # <chainId>.json con gli indirizzi (scritto dall'umano)
├── exports/                # ABI e indirizzi per frontend/backend (generati)
└── lib/                    # dipendenze (forge install)
```

```toml
# foundry.toml
[profile.default]
src = "src"
test = "test"
out = "out"
libs = ["lib"]
solc_version = "0.8.37"
optimizer = true
optimizer_runs = 200
fuzz = { runs = 1000 }
invariant = { runs = 256, depth = 64 }

[fmt]
line_length = 110
```

## 2. Pattern di sicurezza (obbligatori)

| Rischio | Regola |
|---|---|
| Reentrancy | **Checks → Effects → Interactions**: aggiorna lo stato *prima* di trasferire. `ReentrancyGuard` (`nonReentrant`) su ogni funzione che invia ETH o token. |
| Invio di ETH | **Pull payments**: registra il credito e lascia che il destinatario prelevi (`withdraw`). Se invii, usa `call` e controlla il risultato; mai `transfer`/`send`. |
| Token ERC-20 | Sempre `SafeERC20` (`safeTransfer`, `safeTransferFrom`). |
| Controllo accessi | `Ownable2Step` o `AccessControl` di OpenZeppelin; ogni funzione privilegiata ha il suo modificatore e un test che la chiama da un account non autorizzato. |
| Autenticazione | Mai `tx.origin`; sempre `msg.sender`. |
| Casualità | Mai `block.timestamp`, `blockhash` o `prevrandao` come fonte di casualità con valore economico (serve un oracolo VRF). |
| Tempo | `block.timestamp` va bene per scadenze di ore o giorni, non di secondi. |
| Errori | `error` personalizzati (`error NotBuyer();`) invece di stringhe lunghe. |
| Eventi | Un `event` per ogni cambio di stato rilevante: servono al backend per indicizzare. |
| Arrotondamenti | Moltiplica prima di dividere; documenta a favore di chi si arrotonda. |
| Pausa | `Pausable` per i contratti che custodiscono fondi, con un ruolo dedicato. |
| Aggiornabilità | **Preferisci contratti non aggiornabili.** Se i requisiti la chiedono, usa UUPS di OpenZeppelin con i suoi plugin di verifica dello storage layout, e segnala che il ruolo di upgrade è un punto di fiducia centrale. |
| Cicli | Niente cicli su array che possono crescere senza limite. |

### 2.1 Rischi di contesto (da considerare in ogni contratto)

| Rischio | Regola |
|---|---|
| Front-running / MEV | Le transazioni in attesa sono **pubbliche**: chiunque può anticiparle. Per prezzi e scambi passa sempre un limite (`minAmountOut`, `maxPrice`) e una scadenza (`deadline`); per scelte da tenere segrete (aste, voti) usa **commit-reveal**. |
| Firme fuori catena (EIP-712) | Ogni firma include **nonce** per firmatario (consumato all'uso), **scadenza**, e il dominio con `chainId` e `verifyingContract` (`EIP712` di OpenZeppelin): altrimenti si riusa su un'altra rete o un altro contratto. Usa `ECDSA.recover`/`SignatureChecker`, che rifiutano firme malleabili; supporta i wallet-contratto con ERC-1271. |
| Oracoli di prezzo | Mai usare il prezzo istantaneo di un pool DEX (manipolabile con un flash loan). Con Chainlink controlla `answer > 0`, `updatedAt` recente (soglia di obsolescenza) e i decimali del feed. |
| Token "strani" | Token con commissione sul trasferimento, con ribasamento o a 6 decimali (USDC): calcola l'importo ricevuto come differenza di saldo, non dal parametro. Se non li supporti, scrivilo e limita i token ammessi a un elenco. |
| Ruoli privilegiati | In produzione il proprietario/amministratore deve essere un **multisig** (es. Safe 2-di-3) e, per le operazioni che cambiano le regole (commissioni, upgrade, ruoli), passare da un **timelock** (`TimelockController`, es. 48 h) così gli utenti vedono il cambio prima che avvenga. Il contratto lo prevede; il deploy lo configura l'umano. |
| Denial of service | Un destinatario che rifiuta ETH non deve bloccare gli altri (pull payments); niente logica che dipende dal saldo esatto del contratto (`address(this).balance` può essere forzato). |

Prima di un deploy su mainnet con fondi reali: **audit esterno** e, per
importi rilevanti, un programma di bug bounty. Scrivilo sempre in `notesForHuman`.

Ogni funzione `external`/`public` ha commenti **NatSpec** (`@notice`, `@param`, `@return`).

**Stile:** un'istruzione per riga e blocchi `if`/`else` sempre su più righe.
Esegui `forge fmt` e poi `forge build`: i blocchi su una sola riga con più
istruzioni possono essere riformattati in codice che non compila.

## 3. Esempio di riferimento: escrow on-chain

Alternativa on-chain al flusso di `marketplace-escrow` (Stripe). Arbitro
indicato nel contratto, sblocco automatico dopo una scadenza, pull payments.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Deposito trattenuto per un singolo ordine: l'acquirente deposita,
///         il venditore incassa a conferma o scadenza, l'arbitro risolve le contestazioni.
contract OrderEscrow is ReentrancyGuard {
    enum State {
        AwaitingDeposit,
        Funded,
        Disputed,
        Released,
        Refunded
    }

    error NotBuyer();
    error NotArbiter();
    error WrongState(State current);
    error WrongAmount();
    error TooEarly();
    error NothingToWithdraw();
    error TransferFailed();
    error InvalidParties();

    event Deposited(address indexed buyer, uint256 amount);
    event Disputed(address indexed by);
    event Released(address indexed seller, uint256 amount);
    event Refunded(address indexed buyer, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount);

    address public immutable buyer;
    address public immutable seller;
    address public immutable arbiter;
    uint256 public immutable price;
    uint256 public immutable releaseDelay; // es. 7 days
    uint256 public fundedAt;
    State public state;
    mapping(address => uint256) public credits;

    constructor(address _buyer, address _seller, address _arbiter, uint256 _price, uint256 _releaseDelay) {
        // parti valide e distinte, prezzo e scadenza non nulli
        if (
            _buyer == address(0) || _seller == address(0) || _arbiter == address(0) || _buyer == _seller
                || _arbiter == _buyer || _arbiter == _seller || _price == 0 || _releaseDelay == 0
        ) revert InvalidParties();
        buyer = _buyer;
        seller = _seller;
        arbiter = _arbiter;
        price = _price;
        releaseDelay = _releaseDelay;
    }

    function deposit() external payable {
        if (msg.sender != buyer) revert NotBuyer();
        if (state != State.AwaitingDeposit) revert WrongState(state);
        if (msg.value != price) revert WrongAmount();
        state = State.Funded;
        fundedAt = block.timestamp;
        emit Deposited(msg.sender, msg.value);
    }

    /// @notice L'acquirente conferma la ricezione: il venditore può prelevare.
    function confirm() external {
        if (msg.sender != buyer) revert NotBuyer();
        _release();
    }

    /// @notice Chiunque può sbloccare dopo la scadenza, se non ci sono contestazioni.
    function releaseAfterTimeout() external {
        if (block.timestamp < fundedAt + releaseDelay) revert TooEarly();
        _release();
    }

    function dispute() external {
        if (msg.sender != buyer) revert NotBuyer();
        if (state != State.Funded) revert WrongState(state);
        state = State.Disputed;
        emit Disputed(msg.sender);
    }

    /// @notice L'arbitro decide: true = al venditore, false = rimborso all'acquirente.
    function resolve(bool toSeller) external {
        if (msg.sender != arbiter) revert NotArbiter();
        if (state != State.Disputed) revert WrongState(state);
        if (toSeller) {
            state = State.Released;
            credits[seller] += price;
            emit Released(seller, price);
        } else {
            state = State.Refunded;
            credits[buyer] += price;
            emit Refunded(buyer, price);
        }
    }

    /// @notice Pull payment: ognuno preleva il proprio credito.
    function withdraw() external nonReentrant {
        uint256 amount = credits[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credits[msg.sender] = 0; // effects prima di interactions
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    function _release() private {
        if (state != State.Funded) revert WrongState(state);
        state = State.Released;
        credits[seller] += price;
        emit Released(seller, price);
    }
}
```

Questo contratto è stato compilato con solc 0.8.37 e OpenZeppelin 5.6.1,
verificato con `forge fmt --check`, 8 test (fuzz da 1000 esecuzioni e un
attacco di reentrancy respinto) e Slither senza risultati di gravità media o
alta. Le segnalazioni minori restanti (uso di `block.timestamp` per la
scadenza, `call` per inviare ETH) sono previste dal pattern e documentate qui.

Per molti ordini si usa un contratto unico con `mapping(uint256 => Order)`
(o una *factory*), con gli stessi controlli per ordine.

## 4. Test (obbligatori, con Foundry)

Esempio completo e funzionante: `examples/OrderEscrow.sol` e
`examples/OrderEscrow.t.sol` in questa skill (unitari, tempo, fuzz, attacco di reentrancy).

- **Unitari:** ogni funzione, ogni `revert` (`vm.expectRevert(OrderEscrow.NotBuyer.selector)`),
  ogni evento (`vm.expectEmit`), ogni ruolo chiamato da un account non autorizzato (`vm.prank`).
- **Tempo:** `vm.warp` per le scadenze (prima, al limite, dopo).
- **Fuzz:** importi e indirizzi casuali (`function testFuzz_deposit(uint256 amount)`)
  con `vm.assume`/`bound`.
- **Invarianti:** proprietà sempre vere, es. "il saldo del contratto è ≥
  la somma dei crediti" e "i fondi non escono mai due volte".
- **Attacchi:** un contratto attaccante che tenta la reentrancy su `withdraw`.
- Copertura: `forge coverage` ≥ 90% delle righe dei contratti in `src/`.

Comandi che il revisore esegue (devono passare):

```bash
forge fmt --check
forge build --sizes
forge test -vvv
slither . --exclude-dependencies   # se disponibile; niente risultati High/Medium non giustificati
```

Se un avviso di Slither è un falso positivo, giustificalo con un commento
`// slither-disable-next-line <detector>` accompagnato dal motivo.

## 5. Esportazione per frontend e backend

Dopo ogni modifica all'interfaccia di un contratto, aggiorna `contracts/exports/`
con uno script deterministico (in `contracts/script/export-abi.mjs`, eseguito
dopo `forge build`), che genera:

```ts
// contracts/exports/OrderEscrow.ts — GENERATO, non modificare a mano
export const orderEscrowAbi = [ /* ... da out/OrderEscrow.sol/OrderEscrow.json ... */ ] as const;
```

- `as const` è essenziale: wagmi/viem ricavano i tipi TypeScript dall'ABI.
- Gli **indirizzi** non si inventano: frontend e backend li leggono da
  `contracts/deployments/<chainId>.json`, scritto dall'umano dopo il deploy.
  Se un task li richiede e il file manca, fermati (`blocked`).

## 6. Script di deploy (per l'umano)

```solidity
// contracts/script/Deploy.s.sol — eseguito SOLO dall'umano
// forge script script/Deploy.s.sol --rpc-url $RPC_URL --account <keystore> --broadcast --verify
```

- Usa i **keystore** di Foundry (`--account`), mai una chiave in chiaro.
- Ordine: test locali → **testnet** (es. Sepolia o la testnet della L2 scelta)
  → audit indipendente → mainnet.
- Dopo il deploy l'umano aggiorna `deployments/<chainId>.json` e verifica il
  codice sull'explorer.

## 7. Cosa segnalare all'umano (`notesForHuman`)

- Audit di sicurezza esterno prima della mainnet, se il contratto custodisce valore.
- Scelta della rete (mainnet Ethereum o L2) e costi del gas.
- Chi detiene i ruoli amministrativi (meglio un multisig che un singolo indirizzo).
- Aspetti legali e fiscali dell'uso di cripto-attività.
