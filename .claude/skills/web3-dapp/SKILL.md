---
name: web3-dapp
description: >
  Integrazione degli smart contract nel frontend React (wagmi + viem: wallet,
  rete, letture, transazioni, unità, errori) e nel backend Firebase (viem nelle
  Cloud Functions: letture, indicizzazione degli eventi con conferme e reorg,
  login con wallet tramite firma SIWE collegato a Firebase Auth, chiavi RPC).
  Usala per qualsiasi task frontend o backend che usa contratti, wallet o blockchain.
---

# dApp: frontend e backend che usano i contratti

## 0. Regole generali

- I contratti stanno in `contracts/` (competenza `contracts`). Frontend e
  backend li **usano** e non li modificano: importano ABI da `contracts/exports/`
  e indirizzi da `contracts/deployments/<chainId>.json`.
- **Gli importi on-chain sono `bigint`**, mai `number`. Si convertono solo per
  la visualizzazione con `formatUnits` e dall'input utente con `parseUnits`.
- **Mai chiavi private** nel frontend o nel backend. Il backend legge la
  blockchain ma non firma transazioni (salvo requisiti espliciti, §5.4).
- Per lo sviluppo si usano **testnet**. La rete attiva viene dalla configurazione,
  mai da un valore scritto nel codice.

## 1. Frontend: configurazione

Librerie: **wagmi** + **viem** + **@tanstack/react-query**; opzionale una UI
per la connessione dei wallet (RainbowKit, ConnectKit o Reown AppKit) solo se
indicata nei requisiti.

> **Versioni:** prima di scrivere codice verifica con `npm view wagmi version`
> e `npm view viem version` e segui la documentazione **della versione installata**.
> Tra le major di wagmi alcuni hook cambiano nome (es. lo stato della
> connessione è `useConnection` nelle versioni recenti, `useAccount` nella v2).

```ts
// app/frontend/src/web3/config.ts
import { createConfig, http } from "wagmi";
import { sepolia, mainnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";

const chain = import.meta.env.VITE_CHAIN === "mainnet" ? mainnet : sepolia;
export const activeChain = chain;

export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],                       // + walletConnect({ projectId }) se richiesto
  transports: { [chain.id]: http(import.meta.env.VITE_RPC_URL) },
});
```

```tsx
// app/frontend/src/main.tsx (estratto)
<WagmiProvider config={wagmiConfig}>
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
</WagmiProvider>
```

### Avvio senza wallet (obbligatorio)
L'app si apre e funziona in sola lettura **senza wallet installato e senza
connessione**: mostra il pulsante "Connetti wallet" e imposta comunque
`window.__APP_READY__ = true` (il controllo nel browser del revisore non ha
wallet). Senza `VITE_RPC_URL` mostra un avviso invece di andare in errore.

## 2. Frontend: letture e transazioni

```tsx
import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { formatEther } from "viem";
import { orderEscrowAbi } from "@contracts/exports/OrderEscrow";

export function EscrowPanel({ address }: { address: `0x${string}` }) {
  const { data: price } = useReadContract({ address, abi: orderEscrowAbi, functionName: "price" });
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash, confirmations: 2 });

  return (
    <div>
      <p>Prezzo: {price !== undefined ? `${formatEther(price)} ETH` : "…"}</p>
      <button
        disabled={isPending || confirming || price === undefined}
        onClick={() => writeContract({ address, abi: orderEscrowAbi, functionName: "deposit", value: price })}
      >
        {isPending ? "Conferma nel wallet…" : confirming ? "In attesa di conferma…" : "Paga"}
      </button>
      {isSuccess && <p>Pagamento confermato.</p>}
      {error && <p role="alert">{friendlyError(error)}</p>}
    </div>
  );
}
```

Regole:
- **Tre stati visibili** per ogni transazione: firma nel wallet → in attesa di
  conferma → confermata (o fallita). Mostra il link all'explorer con l'hash.
- **Errori comprensibili:** utente che rifiuta la firma (non è un errore grave),
  fondi insufficienti, rete sbagliata, revert del contratto (decodifica gli
  `error` custom dall'ABI e traducili in italiano).
- **Rete sbagliata:** se il wallet è su un'altra rete, chiedi il cambio con
  `useSwitchChain` prima di qualsiasi scrittura.
- Disabilita i pulsanti durante le operazioni: niente doppi invii.
- Indirizzi mostrati abbreviati (`0x1234…abcd`) con il pulsante per copiarli.
- L'alias `@contracts` punta a `../../contracts` in `vite.config.ts` e `tsconfig.json`.

## 3. Firma di messaggi e login con wallet (SIWE)

Per collegare un wallet a un utente Firebase si usa una firma **Sign-In With
Ethereum** (EIP-4361), non una transazione:

1. Il backend genera un **nonce** monouso (`siweNonces/{nonce}` con scadenza di 5 minuti).
2. Il frontend costruisce il messaggio SIWE (dominio, indirizzo, chainId,
   nonce, scadenza) e lo fa firmare con `useSignMessage`.
3. Il backend verifica la firma con viem (`verifySiweMessage` o
   `verifyMessage` + controllo dei campi), **consuma il nonce** in transazione,
   controlla dominio e scadenza.
4. Se valido: crea o collega l'utente e restituisce un **custom token** Firebase
   (`getAuth().createCustomToken(uid)`); il frontend chiama `signInWithCustomToken`.

Mai accettare una firma senza nonce e scadenza: sarebbe riutilizzabile.

### 3.1 Sicurezza per l'utente del wallet

- **Approvazioni ERC-20:** chiedi `approve` per l'**importo esatto** della
  singola operazione, mai `maxUint256` ("illimitato"); un contratto con
  approvazione illimitata può svuotare il saldo se viene compromesso. Se il
  token supporta EIP-2612, preferisci `permit` con scadenza breve.
- **Firme leggibili:** per firme strutturate usa **EIP-712**
  (`useSignTypedData`) con `domain` completo (`name`, `version`, `chainId`,
  `verifyingContract`), così il wallet mostra i campi; mai far firmare hash
  esadecimali opachi o `eth_sign`.
- **Prima di ogni scrittura**, mostra in italiano cosa succederà: contratto
  (indirizzo abbreviato e nome noto), importo, rete. Se l'indirizzo del
  contratto non è quello di `contracts/deployments/<chainId>.json` → blocca.
- **Rete e indirizzi:** controlla `chainId` del wallet contro la rete
  configurata prima di firmare *e* di inviare; valida ogni indirizzo inserito
  dall'utente con `isAddress` e mostralo in formato checksum (`getAddress`).
  Avvisa se l'indirizzo è un contratto quando ci si aspetta una persona.
- **Phishing:** l'app non chiede mai la frase di recupero né la chiave privata;
  scrivilo in un testo visibile vicino al pulsante "Collega wallet".
- **Dati on-chain sono pubblici e permanenti:** mai scrivere on-chain dati
  personali (nomi, email, indirizzi), nemmeno cifrati; on-chain va solo un
  identificativo (es. hash dell'ordine).
- **Backend e indicizzazione:** considera un evento definitivo solo dopo le
  conferme previste (es. 2–12 blocchi secondo la rete); gestisci le
  riorganizzazioni (evento sparito → ripristina lo stato precedente).

## 4. Backend: letture e indicizzazione degli eventi

```ts
// app/backend/src/web3/client.ts
import { createPublicClient, http } from "viem";
import { defineSecret } from "firebase-functions/params";
export const RPC_URL = defineSecret("RPC_URL");                   // chiave del provider RPC
export const publicClient = () => createPublicClient({ transport: http(RPC_URL.value()) });
```

### 4.1 Indicizzare gli eventi (es. ordini pagati on-chain)
- Funzione **pianificata** (es. ogni minuto) che legge i log con `getLogs` a
  blocchi di intervalli limitati (es. 2.000 blocchi), da `lastIndexedBlock + 1`
  fino a `latest − CONFIRMATIONS` (es. 12 su Ethereum, valore della rete nei requisiti).
- **Idempotenza:** documento con id `${txHash}_${logIndex}`; se esiste già, si salta.
- **Reorg:** lavorando solo sui blocchi già confermati, il rischio si riduce;
  salva anche `blockHash` e, se in una rilettura cambia, ricalcola quel blocco.
- Salva `lastIndexedBlock` in `indexer/{contract}` **nella stessa transazione**
  delle scritture.
- Lo stato "pagato" mostrato agli utenti arriva da qui (eventi confermati), mai
  dal frontend.

### 4.2 Letture puntuali
`publicClient().readContract({ address, abi, functionName, args })` per
verifiche nelle Function (es. "il deposito è davvero avvenuto?") prima di
cambiare stati su Firestore.

### 4.3 Chiavi RPC
- Backend: URL del provider con chiave in **Secret Manager**.
- Frontend: URL RPC con una chiave **separata**, limitata per dominio e con
  quote basse, oppure un RPC pubblico per la sola lettura.

### 4.4 Firmare dal backend (solo se i requisiti lo impongono)
Se il server deve inviare transazioni (es. l'arbitro automatico), **non** si
usa una chiave in variabile d'ambiente: serve un firmatario gestito (KMS o un
servizio di wallet gestiti), con limiti di importo e un allarme. Fermati e
segnala `blocked`: la decisione e la configurazione spettano all'umano.

## 5. Test

- **Frontend:** Vitest con wagmi simulato (connettore `mock` di wagmi), test
  dei tre stati della transazione, del rifiuto della firma e della rete sbagliata.
  Formattazione degli importi con `bigint`.
- **Backend:** indicizzatore testato con log finti (stesso evento due volte
  → una sola scrittura; reorg simulato), verifica SIWE con firme generate da un
  account di test di viem (`privateKeyToAccount` con chiave **di test** creata
  nel test, mai una chiave reale).
- **End-to-end locale (opzionale):** `anvil` di Foundry come blockchain locale.
