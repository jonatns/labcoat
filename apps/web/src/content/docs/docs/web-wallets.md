---
title: Wallet integrations
description: Connect the dev wallet, built-in browser adapters, wallet libraries, or external PSBT signers to the generated Labcoat client.
---

Every write on the [generated web client](/docs/web-apps/#send-transactions)
takes a `LabcoatWallet`. Pick the integration path that fits your app:

| Scenario | Recommended path | Extra packages |
| --- | --- | --- |
| Local development on Labcoat Network | `await labcoat.connect()` (dev wallet) | None |
| Browser extensions (UniSat, Xverse, OKX, Leather, Subfrost) | Built-in adapters via `labcoat.availableWallets()` + `labcoat.connect({ wallet })` | None |
| App already uses a Bitcoin wallet kit | Wrap LaserEyes or Sats Connect in `LabcoatWallet` | `@omnisat/lasereyes` or `sats-connect` |
| Hardware wallet, QR signer, or server-assisted flow | Split `prepare` + `broadcast`, or wrap Subfrost remote signing | None |

## Built-in wallets and a wallet picker

The generated client includes the local **dev wallet** and zero-dependency
adapters for five browser extensions (`unisat`, `xverse`, `okx`, `leather`,
`subfrost`).

`labcoat.availableWallets()` returns the IDs available in the current browser
and network (`['dev']` on Labcoat Network, plus any installed extensions on
public networks). `connect()` never guesses a wallet on a public network—your
UI lets the user pick one:

```tsx
'use client';

import { useEffect, useState } from 'react';
import {
  WalletRejectedError,
  type BrowserWalletId,
  type LabcoatWallet,
} from '@/labcoat/client';
import { labcoat } from '@/lib/labcoat';

type WalletOption = 'dev' | BrowserWalletId;

export function WalletPicker({
  wallet,
  onChange,
}: {
  wallet: LabcoatWallet | null;
  onChange: (wallet: LabcoatWallet | null, address: string | null) => void;
}) {
  const [options, setOptions] = useState<WalletOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOptions(labcoat.availableWallets());
  }, []);

  async function select(id: WalletOption) {
    setError(null);
    try {
      const next =
        id === 'dev'
          ? await labcoat.connect({ approve: true })
          : await labcoat.connect({ wallet: id });
      const accounts = await next.getAccounts();
      onChange(next, accounts[0]?.address ?? null);
    } catch (err) {
      if (err instanceof WalletRejectedError) {
        setError('Connection declined in wallet.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not connect wallet.');
    }
  }

  if (wallet) {
    return (
      <button type="button" onClick={() => onChange(null, null)}>
        Disconnect {wallet.name}
      </button>
    );
  }

  if (options.length === 0) {
    return <p>No supported Bitcoin wallet extension detected.</p>;
  }

  return (
    <div>
      {options.map((id) => (
        <button key={id} type="button" onClick={() => select(id)}>
          Connect {id === 'dev' ? 'Labcoat dev wallet' : id}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
```

### Built-in adapter notes

| Adapter ID | Notes |
| --- | --- |
| `dev` | Labcoat Network only. Auto-mines after broadcast unless `mine: false`; pass `approve: true` to test an in-page approve/reject dialog. |
| `unisat`, `xverse`, `okx`, `leather` | Verify the extension is switched to the manifest's network before signing. The client spends Taproot and native SegWit (P2WPKH) outputs; if a wallet uses nested SegWit for payment, fund its Taproot address for fees. |
| `subfrost` | Reports the selected Taproot address. Maps extension cancellations to `WalletRejectedError` and 60-second request timeouts to `WALLET_ERROR`. Allows fee increases only when taken from change; if the extension adds an input or output, the client rejects the signed transaction—prepare again with a higher `feeRate`. |

## The `LabcoatWallet` interface

Any object implementing these three required members works anywhere the client
accepts `{ wallet }` (or as the default in `createClient({ wallet })`):

```ts
export interface WalletAccount {
  address: string;
  publicKey?: string; // 33-byte compressed hex, or 32-byte x-only hex for Taproot
  purpose?: 'payment' | 'ordinals'; // omit when one address holds both BTC and Alkanes
}

export interface SignPsbtRequest {
  psbt: string; // base64 BIP-174 PSBT with witnessUtxo on every input
  inputs: { index: number; address: string }[];
  summary: TransactionSummary;
}

export type SignedTransaction = { psbt: string } | { hex: string };

export interface LabcoatWallet {
  readonly name: string;
  getAccounts(): Promise<WalletAccount[]>;
  signPsbt(request: SignPsbtRequest): Promise<SignedTransaction>;
  readonly raisesFee?: boolean;
  afterBroadcast?(txid: string): Promise<void>;
}
```

Implementation rules:

- **`getAccounts()` runs before every write.** Return the account currently
  selected in the wallet, not a stale snapshot from page load. Label separate
  BTC and asset addresses as `purpose: 'payment'` and `purpose: 'ordinals'`.
- **Sign only; let Labcoat broadcast.** Return `{ psbt }` (base64 or hex,
  finalized or not) or `{ hex }` (finished raw transaction).
- **Map user cancellations to `WalletRejectedError`.** Signing has no client
  timeout; the confirmation timeout starts only when your app calls `tx.wait()`.

## Wrapping wallet libraries

If your app already manages wallet state with a Bitcoin wallet library, wrap
its connected account and `signPsbt` call into a `LabcoatWallet`. Adjust the
import path (`@/labcoat/client`) to match your `--out-dir`.

### LaserEyes

Wraps `useLaserEyes` from `@omnisat/lasereyes` (`0.0.163`):

```ts
import { useMemo } from 'react';
import { useLaserEyes } from '@omnisat/lasereyes';
import {
  LabcoatClientError,
  WalletRejectedError,
  type LabcoatWallet,
  type WalletAccount,
} from '@/labcoat/client';

export function useLabcoatWallet(): LabcoatWallet | null {
  const {
    connected,
    provider,
    address,
    publicKey,
    paymentAddress,
    paymentPublicKey,
    signPsbt,
  } = useLaserEyes();

  return useMemo(() => {
    if (!connected || !address) return null;

    return {
      name: provider ?? 'LaserEyes',
      async getAccounts() {
        if (!paymentAddress || paymentAddress === address) {
          return [{ address, publicKey }];
        }
        const accounts: WalletAccount[] = [
          { address, publicKey, purpose: 'ordinals' },
          { address: paymentAddress, publicKey: paymentPublicKey, purpose: 'payment' },
        ];
        return accounts;
      },
      async signPsbt({ psbt, inputs }) {
        const signed = await signPsbt({
          tx: psbt,
          finalize: true,
          broadcast: false,
          inputsToSign: inputs,
        }).catch((error: unknown) => {
          const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
          if (code === 4001 || /reject|cancel|denied/i.test(String(message))) {
            throw new WalletRejectedError(provider ?? 'LaserEyes', String(message));
          }
          throw error;
        });

        if (!signed?.signedPsbtHex) {
          throw new LabcoatClientError('WALLET_ERROR', 'the wallet returned no signed transaction');
        }
        return { psbt: signed.signedPsbtHex };
      },
    };
  }, [connected, provider, address, publicKey, paymentAddress, paymentPublicKey, signPsbt]);
}
```

:::note[LaserEyes tips]
Mount `LaserEyesProvider` outside React `StrictMode` in development (StrictMode's
double mount disposes the first client). On Labcoat Network, use the built-in
dev wallet rather than LaserEyes Xverse regtest. If you use the `@omnisat/lasereyes-core@next`
0.1 pre-release, wire the same `LabcoatWallet` shape from `useAccount` and
`useSignPsbt`.
:::

### Sats Connect

Wraps `sats-connect` (`4.2+`):

```ts
import Wallet, { AddressPurpose, RpcErrorCode } from 'sats-connect';
import {
  LabcoatClientError,
  WalletRejectedError,
  type LabcoatWallet,
  type WalletAccount,
} from '@/labcoat/client';

const NAME = 'Sats Connect';

function mapError(error: { code: number; message: string }): LabcoatClientError {
  return error.code === RpcErrorCode.USER_REJECTION
    ? new WalletRejectedError(NAME, error.message)
    : new LabcoatClientError('WALLET_ERROR', `${NAME}: ${error.message}`);
}

export const satsConnectWallet: LabcoatWallet = {
  name: NAME,
  async getAccounts() {
    const res = await Wallet.request('wallet_connect', {
      addresses: [AddressPurpose.Ordinals, AddressPurpose.Payment],
    });
    if (res.status === 'error') throw mapError(res.error);

    const accounts: WalletAccount[] = [];
    for (const { address, publicKey, purpose } of res.result.addresses) {
      if (purpose === AddressPurpose.Ordinals) {
        accounts.push({ address, publicKey, purpose: 'ordinals' });
      } else if (purpose === AddressPurpose.Payment) {
        accounts.push({ address, publicKey, purpose: 'payment' });
      }
    }
    return accounts;
  },
  async signPsbt({ psbt, inputs }) {
    const signInputs: Record<string, number[]> = {};
    for (const { index, address } of inputs) {
      (signInputs[address] ??= []).push(index);
    }
    const res = await Wallet.request('signPsbt', { psbt, signInputs, broadcast: false });
    if (res.status === 'error') throw mapError(res.error);
    return { psbt: res.result.psbt };
  },
};
```

You can also inspect `res.result.network.bitcoin.name` (`'Mainnet'`, `'Signet'`)
against `labcoat.network` to prompt users on the wrong network before signing.

### Subfrost remote signing

For phone-paired signing sessions following Subfrost's
[remote signing reference](https://docs.subfrost.io/api-reference/guides/walletconnect),
wrap the accepted session:

```ts
import { WalletRejectedError, type LabcoatWallet } from '@/labcoat/client';
import { base64ToBytes, bytesToHex } from '@/labcoat/transaction';

interface SubfrostSession {
  getAccounts(): Promise<string[]>;
  signPsbt(psbtHex: string, addresses?: string[]): Promise<string>;
}

export function subfrostRemoteWallet(session: SubfrostSession): LabcoatWallet {
  const name = 'Subfrost';
  return {
    name,
    getAccounts: async () => (await session.getAccounts()).map((address) => ({ address })),
    async signPsbt({ psbt, inputs }) {
      const addresses = [...new Set(inputs.map((input) => input.address))];
      try {
        return { psbt: await session.signPsbt(bytesToHex(base64ToBytes(psbt)), addresses) };
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('wc:user_rejected')) {
          throw new WalletRejectedError(name);
        }
        throw error;
      }
    },
  };
}
```

## Prepare and broadcast separately

When a hardware device, QR signer, or external service signs the PSBT out of
band, split a write into `prepare` and `broadcast`:

```ts
const prepared = await counter.prepare.increment({
  accounts: [{ address, publicKey }],
  feeRate: 2,
});

// Send prepared.psbt (base64) to your external signer.
// prepared.inputs and prepared.summary describe what will be signed.
const signedPsbt = await signExternally(prepared.psbt);

const tx = await labcoat.broadcast(prepared, { psbt: signedPsbt });
const receipt = await tx.wait();
```

`prepare` simulates the call, selects UTXOs, and builds the unsigned PSBT
without prompting a wallet. `broadcast` verifies that the signed transaction
matches `prepared` before sending it (`allowFeeChange: true` permits wallets
that raise the fee solely by reducing change, capped at 100,000 sats).

UTXOs chosen by `prepare` are not locked. If one is spent before the signature
returns, `broadcast` fails with the node's error—call `prepare` again.

## Check a browser wallet on signet

Before releasing a signet app, verify these five flows against your target
wallet extension:

1. **Generate and proxy:** [Deploy to signet](/docs/deploy-to-signet/), run
   `labcoat --network signet generate web`, and configure your server's
   [`/rpc` route](/docs/web-apps/#reach-subfrost-from-a-browser) with
   `SUBFROST_API_KEY`.
2. **Connect and match network:** Switch the extension to signet, fund its
   Taproot address, connect from the app, and confirm the displayed address.
3. **Decline a signature:** Trigger a write with an explicit `feeRate`, inspect
   the fee and outputs in the wallet prompt, and click Reject. Confirm your UI
   catches `WalletRejectedError` and sends no transaction.
4. **Approve and confirm:** Repeat the write, approve it, and verify `tx.wait()`
   resolves with the decoded return value once the signet block is indexed.
5. **Switch accounts and preserve assets:** Switch accounts in the extension
   and confirm the next write spends from the new account. If your contract
   takes Alkane inputs, verify unrelated Alkanes stay untouched.
