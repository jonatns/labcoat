---
title: JSON-RPC and dev signer
description: Wire reference for Labcoat Network's Bitcoin Core, Alkanes index, snapshot, identity, and local dev-signer JSON-RPC methods.
---

While [Labcoat Network](/docs/labcoat-network/) is running, it serves Bitcoin
Core-style JSON-RPC at `http://127.0.0.1:18443` (or the port set by
`LABCOAT_RPC_PORT`) for the CLI, scripts, tests, and browser apps.

## Supported JSON-RPC methods

- **Chain and transactions:** `getblockcount`, `getblockhash`, `getblock`,
  `getrawtransaction`, `gettxout`, `sendrawtransaction`, `testmempoolaccept`,
  `getmempoolinfo`, `getrawmempool`, and `generatetoaddress`.
- **Indexes:** `secondaryheight` and `secondaryview` for `alkanes` and
  `esplora`, plus `metashrew_height` and `metashrew_view`.
- **In-memory snapshots:** `labcoat_snapshot` returns an ID, and
  `labcoat_revert` with that ID restores the chain, mempool, and index to that
  point in memory. Reverting consumes that snapshot and any later ones (like
  Hardhat's `evm_revert`). IDs are never reused, so retrying a spent ID returns
  `false` and changes nothing.
- **Dev signing:** `labcoat_dev_addresses` and `labcoat_dev_sign_psbt` sign
  PSBTs with the built-in wallet; see [Dev signer](#dev-signer).
- **Identity:** `labcoat_info` returns the serving release, data directory, and
  whether the dev signer is enabled (`"devSigner": true`). Labcoat only reuses
  a node whose identity matches the active data home and release, and refuses
  to stop unrecognized processes or networks belonging to another data home.

```bash
id=$(curl -s -d '{"jsonrpc":"2.0","id":1,"method":"labcoat_snapshot"}' http://127.0.0.1:18443 | jq .result)
labcoat mine 5
curl -s -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"labcoat_revert\",\"params\":[$id]}" http://127.0.0.1:18443
```

For disk-backed chain snapshots that survive restarts, use `labcoat snapshot`
and `labcoat restore` (see [Labcoat Network and wallets](/docs/labcoat-network/#operate-the-local-services)).

## Dev signer

While Labcoat Network is up, its JSON-RPC endpoint signs transactions for the
built-in wallet. A web page or headless test builds an unsigned PSBT, posts it,
and receives it back signed—with no wallet extension and no private key in the
app.

The client emitted by `labcoat generate web` uses this automatically as its dev
wallet; see [Send transactions](/docs/web-apps/#send-transactions). The
sections below specify the wire contract for custom clients.

`labcoat up --ci` and `labcoat status --json` report dev signer readiness, and
`labcoat doctor` includes a `dev signer` check:

```json
"dev_signer": {
  "available": true,
  "rpc": "http://127.0.0.1:18443",
  "methods": ["labcoat_dev_addresses", "labcoat_dev_sign_psbt"],
  "address": "bcrt1p..."
}
```

`dev_signer` lives at `result.status.dev_signer` in `up` output and
`result.dev_signer` in `status` output. When `available` is `false`, `reason`
explains why and `address` is omitted.

### `labcoat_dev_addresses`

Parameters: `[]`. Result:

```json
{
  "network": "regtest",
  "fingerprint": "a6de2bdb",
  "addresses": [
    {
      "address": "bcrt1p...",
      "type": "p2tr",
      "derivationPath": "m/86'/1'/0'/0/0",
      "internalKey": "<32-byte x-only key, hex>",
      "outputKey": "<32-byte x-only key, hex>",
      "scriptPubKey": "5120<outputKey>"
    }
  ]
}
```

`addresses[0]` is the built-in wallet's primary address, which `labcoat up`
funds and the CLI spends from. `internalKey` is the BIP-86 internal key (a PSBT
input's `tapInternalKey`); `outputKey` is the tweaked key paid by
`scriptPubKey`. `fingerprint` is the BIP-32 master fingerprint, or `null`.

### `labcoat_dev_sign_psbt`

Parameters: `[psbt, options]`.

- `psbt`: a BIP-174 (version 0) PSBT encoded as base64. Every input requires
  its `witnessUtxo`, including inputs the wallet does not own, because Taproot
  signatures commit to every spent output.
- `options`: optional `{ "finalize": boolean }`. `finalize` defaults to `true`.

Result:

```json
{
  "psbt": "<base64>",
  "signedInputs": [0],
  "complete": true,
  "hex": "<raw transaction, hex>",
  "txid": "<transaction id>"
}
```

- `psbt` is the PSBT with the wallet's inputs signed. With `finalize: true`,
  those inputs carry `finalScriptWitness`; with `finalize: false`, they carry
  `tapKeySig`.
- `signedInputs` lists the input indexes signed by this call. It is empty (and
  `psbt` is unchanged) when none of the inputs belong to the built-in wallet.
- `complete` is `true` when every input is finalized. `hex` and `txid` are
  present only when `complete` is `true` (never with `finalize: false`).

The wallet signs Taproot key-path inputs (BIP-86, no script tree) for its first
1,000 receive and change addresses using `SIGHASH_DEFAULT`. Inputs belonging to
other wallets, already signed or finalized inputs, script-path spends, and
P2WPKH/P2SH/P2PKH inputs are left untouched. Requesting a sighash type other
than `SIGHASH_DEFAULT` on a wallet-owned input returns an error.

### JSON-RPC errors

Errors return JSON-RPC error objects with HTTP status 200, matching Bitcoin
Core error codes where applicable:

| Code | Meaning |
| --- | --- |
| `-32601` | Method not found: the endpoint is not a Labcoat Network serving a dev signer |
| `-32000` | Request did not originate from this machine; see [Security boundaries](#security-boundaries) |
| `-18` | Built-in wallet does not exist yet; run `labcoat up` |
| `-4` | Built-in wallet could not be opened or failed to sign |
| `-22` | `psbt` is not valid base64 PSBT data |
| `-8` | Invalid parameters: missing `psbt`, non-object `options`, missing `witnessUtxo`, or non-`SIGHASH_DEFAULT` sighash type |

### Broadcast and confirm

The same endpoint broadcasts and mines transactions:

1. `sendrawtransaction` with `[hex]` validates the transaction, inserts it into
   the mempool, and returns its txid. Rejections return Bitcoin Core codes and
   reasons (for example `-26` with `min relay fee not met`).
2. Labcoat Network does not mine automatically. `generatetoaddress` with
   `[1, address]` mines a block containing mempool transactions and returns its
   hash. The Alkanes index includes the block before the call returns.
3. `getrawtransaction` with `[txid, true]` then reports `confirmations: 1`
   (before mining, `confirmations` is absent).

```bash
rpc() { curl -s -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$1\",\"params\":$2}" http://127.0.0.1:18443; }
address=$(rpc labcoat_dev_addresses '[]' | jq -r '.result.addresses[0].address')
signed=$(rpc labcoat_dev_sign_psbt "[\"$PSBT\"]")
rpc sendrawtransaction "[\"$(echo "$signed" | jq -r .result.hex)\"]"
rpc generatetoaddress "[1, \"$address\"]"
```

### Security boundaries

Because the dev signer signs without a prompt, Labcoat restricts what it signs
and who can reach it:

- **Labcoat Network only:** No other network runs a Labcoat process to serve
  these methods, and no flag or environment variable enables them elsewhere.
- **Built-in wallet only:** It signs exclusively with the random regtest key
  created by `labcoat up` under a public passphrase. It never touches keystores
  selected by `--wallet-file`, `LABCOAT_WALLET_FILE`, `labcoat.toml`, or a
  symlink placed at the built-in wallet path.
- **Loopback binding:** The server listens on `127.0.0.1` only.
- **Origin and Host checks:** Requests with an `Origin` header are accepted
  only from `localhost`, `*.localhost`, or a loopback IP, and requests with any
  other `Host` header are refused to block DNS rebinding. Local scripts and
  tests that send no `Origin` header are allowed.

Browser apps reach the endpoint through their dev server's same-origin proxy,
so open them at `http://localhost:<port>`. Opening an app via a LAN IP or
tunnel changes the origin and fails signing with `-32000`.

:::caution[Never fund the built-in wallet on another network]
The built-in wallet's regtest coins have no value and its passphrase is public.
Never send real or testnet coins to its addresses—a Taproot key signs the same
on every Bitcoin network.
:::
