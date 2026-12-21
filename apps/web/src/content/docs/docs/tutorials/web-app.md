---
title: A web app
description: Build a Next.js page for the starter Counter that reads on-chain state, connects a wallet, sends signed transactions, and handles reverts.
---

This tutorial puts a Next.js App Router frontend in front of the starter
Counter contract. You will generate a typed TypeScript client, wire one `/rpc`
route that works on both Labcoat Network and Signet, connect a wallet, send
signed transactions with live status updates, and handle contract reverts.

Try **Increment** in the Counter example to see the interaction your app will
implement. The wallet and RPC steps below run in your own project.

**[Open in Playground](https://play.labcoat.sh/?example=counter&mode=browser)**

**Prerequisites:** [Labcoat](/docs/getting-started/installation/), its
[compilation prerequisites](/docs/getting-started/installation/#compilation-prerequisites),
Node.js 20.9+, and basic familiarity with React and TypeScript.

## Architecture

```text
Browser (page.tsx) ──▶ POST /rpc (Next.js Route Handler) ──▶ Labcoat Network / Subfrost
   │                        validates RPC methods &             chain, Alkanes index,
   │                        attaches SUBFROST_API_KEY           local dev signer
   └─ imports typed client emitted by `labcoat generate web`
```

Using a Next.js Route Handler for `/rpc` from step 1 avoids CORS issues locally
and carries straight over to Signet with zero proxy rewrites.

## 1. Deploy the Counter

```bash
labcoat init counter-app
cd counter-app
labcoat up
labcoat deploy
```

`labcoat up` starts Labcoat Network with a funded dev wallet. `labcoat deploy`
builds and deploys `counter` (typically ID `2:1`) and records it in
`labcoat.lock`.

Keep this terminal in `counter-app`.

## 2. Create the Next.js app and generate the client

Create a TypeScript App Router project inside `web/`:

```bash
npx create-next-app@latest web --ts --app --src-dir --no-tailwind --yes
```

Generate the dependency-free TypeScript client into `web/src/labcoat`:

```bash
labcoat generate web --out-dir web/src/labcoat
```

```text
✓ Generate web succeeded

Abis       counter
Build dir  /path/to/counter-app/build
Contracts  1
Files      manifest.ts, abi/document.ts, abi/counter.ts, abi/index.ts, client.ts, errors.ts, transaction.ts, wallet.ts, exchange.ts
Network    labcoat
Out dir    /path/to/counter-app/web/src/labcoat
```

The generated client uses `bigint` literals. In `web/tsconfig.json`, ensure
`compilerOptions.target` is `"ES2020"` or newer:

```json
{
  "compilerOptions": {
    "target": "ES2020"
  }
}
```

## 3. Add the `/rpc` route and client module

Create `web/src/app/rpc/route.ts`. This single handler proxies allowed JSON-RPC
methods to `MANIFEST.rpcUrl` locally and automatically attaches
`SUBFROST_API_KEY` when you switch to Signet later:

```ts
// web/src/app/rpc/route.ts
import { MANIFEST } from '@/labcoat/manifest';

const PUBLIC_METHODS = new Set([
  'metashrew_height',
  'metashrew_view',
  'esplora_address::utxo',
  'esplora_tx::hex',
  'esplora_tx::status',
  'gettxout',
  'sendrawtransaction',
]);

const LOCAL_METHODS = new Set([
  'secondaryheight',
  'secondaryview',
  'gettxout',
  'sendrawtransaction',
  'generatetoaddress',
  'labcoat_dev_addresses',
  'labcoat_dev_sign_psbt',
]);

function isAllowed(payload: unknown, allowed: Set<string>): boolean {
  const calls = Array.isArray(payload) ? payload : [payload];
  return (
    calls.length > 0 &&
    calls.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { method?: unknown }).method === 'string' &&
        allowed.has((item as { method: string }).method),
    )
  );
}

export async function POST(request: Request) {
  const rpcUrl = process.env.LABCOAT_RPC_TARGET ?? MANIFEST.rpcUrl;
  let target: URL;
  try {
    target = new URL(rpcUrl);
  } catch {
    return new Response('Set LABCOAT_RPC_TARGET to the upstream RPC URL', { status: 500 });
  }

  const body = await request.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return new Response('Invalid JSON-RPC payload', { status: 400 });
  }

  const isLocal = MANIFEST.rpcDialect === 'labcoat';
  if (!isAllowed(parsed, isLocal ? LOCAL_METHODS : PUBLIC_METHODS)) {
    return new Response('RPC method not permitted', { status: 403 });
  }

  const headers = new Headers({ 'content-type': 'application/json' });
  const origin = request.headers.get('origin');
  if (isLocal && origin) headers.set('origin', origin);

  const isSubfrost =
    target.hostname === 'subfrost.io' || target.hostname.endsWith('.subfrost.io');
  if (isSubfrost && process.env.SUBFROST_API_KEY) {
    headers.set('x-subfrost-api-key', process.env.SUBFROST_API_KEY);
  }

  const upstream = await fetch(target, {
    method: 'POST',
    headers,
    body,
    redirect: 'manual',
  });

  const responseHeaders = new Headers({ 'content-type': 'application/json' });
  const retryAfter = upstream.headers.get('retry-after');
  if (retryAfter) responseHeaders.set('retry-after', retryAfter);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
```

Next, create `web/src/lib/labcoat.ts` so every client component shares one
typed client and contract handle:

```ts
// web/src/lib/labcoat.ts
import { createClient } from '@/labcoat/client';

export const labcoat = createClient({ rpc: '/rpc' });
export const counter = labcoat.contract('counter');
```

## 4. Build the Counter page

Replace `web/src/app/page.tsx`. The component reads the count, lets the user
connect an available wallet (the dev wallet locally, or installed browser
extensions on public networks), disables buttons while a transaction is in
flight, and handles both rejections and contract reverts:

```tsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ContractRevertError,
  WalletRejectedError,
  type BrowserWalletId,
  type LabcoatWallet,
  type WriteResult,
} from '@/labcoat/client';
import { MANIFEST } from '@/labcoat/manifest';
import { counter, labcoat } from '@/lib/labcoat';

type WalletOption = 'dev' | BrowserWalletId;

export default function Home() {
  const [count, setCount] = useState<bigint | null>(null);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [wallet, setWallet] = useState<LabcoatWallet | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const refresh = useCallback(async () => {
    try {
      setCount(await counter.read.getCount());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Failed to read counter.');
    }
  }, []);

  useEffect(() => {
    setWallets(labcoat.availableWallets());
    void refresh();
  }, [refresh]);

  async function connectWallet(id: WalletOption) {
    setStatus('');
    try {
      const next =
        id === 'dev'
          ? await labcoat.connect({ approve: true })
          : await labcoat.connect({ wallet: id });
      const accounts = await next.getAccounts();
      setWallet(next);
      setAddress(accounts[0]?.address ?? null);
    } catch (error) {
      if (error instanceof WalletRejectedError) {
        setStatus('Connection declined in wallet.');
      } else {
        setStatus(error instanceof Error ? error.message : 'Could not connect wallet.');
      }
    }
  }

  async function send(write: (active: LabcoatWallet) => Promise<WriteResult<bigint>>) {
    if (!wallet || busy) return;
    setBusy(true);
    setStatus('Waiting for signature…');

    try {
      const tx = await write(wallet);
      const { value } = await tx.wait({
        onStatus: (update) => {
          if (update.status === 'pending') setStatus('In mempool, waiting for block…');
          if (update.status === 'confirmed') setStatus('Confirmed, waiting for index…');
        },
      });
      setStatus(`Confirmed (${tx.txid.slice(0, 12)}…) — count is now ${value}.`);
      await refresh();
    } catch (error) {
      if (error instanceof WalletRejectedError) {
        setStatus('Rejected in wallet. Nothing was sent.');
      } else if (error instanceof ContractRevertError) {
        setStatus(`Contract reverted: ${error.reason}`);
      } else {
        setStatus(error instanceof Error ? error.message : 'Transaction failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  const feeRate = MANIFEST.rpcDialect === 'labcoat' ? undefined : 2;

  return (
    <main style={{ maxWidth: 480, margin: '3rem auto', fontFamily: 'system-ui' }}>
      <h1>Counter ({MANIFEST.network})</h1>
      <p style={{ fontSize: '2rem', fontWeight: 600 }}>
        {count === null ? '…' : count.toString()}
      </p>

      {!wallet ? (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {wallets.map((id) => (
            <button key={id} type="button" onClick={() => connectWallet(id)}>
              Connect {id === 'dev' ? 'Labcoat dev wallet' : id}
            </button>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <small>
            Connected: {wallet.name} ({address?.slice(0, 14)}…)
          </small>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => send((w) => counter.write.increment({ wallet: w, feeRate }))}
            >
              {busy ? 'Sending…' : '+1'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setWallet(null);
                setAddress(null);
              }}
            >
              Disconnect
            </button>
          </div>
        </div>
      )}

      {status && <p style={{ marginTop: '1rem' }}>{status}</p>}
    </main>
  );
}
```

Start Next.js in a second terminal bound to `localhost`:

```bash
npm --prefix web run dev -- --hostname localhost
```

:::caution[Bind Next.js to `localhost` during local dev]
Without `--hostname localhost`, Next.js also binds to your LAN address,
exposing `/rpc` (and the local dev signer) to other devices on your network.
:::

Open `http://localhost:3000`:

1. Click **Connect Labcoat dev wallet**.
2. Click **+1**. Because `connect({ approve: true })` is enabled, an in-page
   approval dialog displays the contract (`counter (2:1)`), method, recipient,
   and fee.
3. Click **Approve**—the count updates to `1` and displays the transaction ID.
   Click **+1** again and choose **Reject** to see `WalletRejectedError`
   handled cleanly.

You can trace the browser's transaction from the CLI just like any other call:

```bash
labcoat trace <txid>
```

## 5. Update the contract and test reverts

Add a `decrement` method that reverts at zero. In `contracts/counter/src/lib.rs`,
add the variant to `CounterMessage`:

```rust
    #[opcode(2)]
    #[returns(u128)]
    Decrement,
```

and its handler to `impl Counter`:

```rust
    fn decrement(&self) -> Result<CallResponse> {
        let mut pointer = self.count_pointer();
        let count = pointer
            .get_value::<u128>()
            .checked_sub(1)
            .ok_or_else(|| anyhow!("the count is already zero"))?;
        pointer.set_value::<u128>(count);
        self.response_with_count(count)
    }
```

Deploy the new contract and regenerate the client so TypeScript picks up
`counter.write.decrement` and the new contract ID (`2:2`):

```bash
labcoat deploy
labcoat generate web --out-dir web/src/labcoat
```

Add the **−1** button beside **+1** in `web/src/app/page.tsx`:

```tsx
<button
  type="button"
  disabled={busy}
  onClick={() => send((w) => counter.write.decrement({ wallet: w, feeRate }))}
>
  −1
</button>
```

Reload `http://localhost:3000`. The redeployed contract starts at `Count: 0`.
Click **−1**: before asking the wallet to sign, `write.decrement` simulates the
call against live indexed state, catches the revert, and throws
`ContractRevertError` with `reason: "Error: the count is already zero"`—no
signature prompt appears and no fee is paid.

## 6. Switch to signet with zero route changes

Because `app/rpc/route.ts` and `WalletPicker` already support both dialects,
moving this app to Bitcoin signet takes three steps:

1. [Deploy the Counter to signet](/docs/deploy-to-signet/) and regenerate the
   client for signet:

   ```bash
   labcoat --network signet generate web --out-dir web/src/labcoat
   ```

2. Add your Subfrost API key to `web/.env.local` (git-ignored):

   ```bash
   SUBFROST_API_KEY=your-key
   ```

3. Restart `npm --prefix web run dev -- --hostname localhost`, switch an
   installed wallet extension (such as UniSat) to signet with funded Taproot
   coins, and click **Connect unisat**.

## Clean up

Stop the dev server with Ctrl-C, then stop Labcoat Network:

```bash
labcoat down
```

## Next steps

- [Web apps](/docs/web-apps/) covers client options, packed `Vec<u8>` decoders,
  factory-created contracts, height pinning (`at()`), and Subfrost rate limits.
- [Wallet integrations](/docs/web-wallets/) covers LaserEyes, Sats Connect,
  separate PSBT signing (`prepare` / `broadcast`), and the signet checklist.
- [JSON-RPC and dev signer](/docs/reference/rpc/#dev-signer) documents the
  wire contract behind the dev wallet.
