---
title: Core concepts
description: The Alkanes mental model for Rust developers — contract IDs, protostones, UTXO-bound assets, ABIs, and Labcoat's state files.
---

If you know Rust (or Ethereum/Solana smart contracts) and are new to Alkanes on
Bitcoin, this page gives you the mental model behind every Labcoat command in
three minutes.

## From source to trace

```text
contracts/<name>/src/lib.rs   Rust library with #[derive(MessageDispatch)]
           │
           │  labcoat test    in-memory WASIp1 harness (no chain)
           │  labcoat build   wasm32-unknown-unknown + __meta ABI
           ▼
build/<name>.wasm + .abi.json
           │
           │  labcoat deploy  taproot commit/reveal envelope (deploy.rs)
           ▼
Bitcoin transaction ──▶ OP_RETURN carries a protostone (cellpack + edicts)
           │
           │  Alkanes indexer executes Wasm deterministically at block height
           ▼
Indexed state + trace ──▶ labcoat simulate / labcoat trace / web client
```

Bitcoin itself does not execute WebAssembly. Instead, Alkanes transactions
embed contract bytecode and calls inside Bitcoin transactions (commit/reveal
witness envelopes and `OP_RETURN` **protostones**), and every Alkanes indexer
replays those transactions in block order to compute identical contract state
and execution traces.

**Labcoat Network** runs a local Bitcoin regtest chain and the Alkanes indexer
together inside `labcoat` so you get instant blocks, deterministic traces, and
zero faucet friction while developing.

## Three shifts if you come from EVM or Solana

### 1. Contract code is immutable, and IDs are `block:tx` pairs

Once a contract is deployed, its WebAssembly bytecode can never change.
Contracts are identified by two numbers written `block:tx`:

| ID pattern | How it is created | When to use it |
| --- | --- | --- |
| `2:n` | Auto-assigned next free sequence number (`d.contract("counter", "counter")`) | Most application contracts |
| `4:N` | Reserved predictable ID (`d.contract("token", "token").reserve(65011)`) | Well-known templates or IDs other contracts reference ahead of time |
| `32:0`, etc. | Existing protocol or third-party Alkanes (`d.external(...)`) | Shared assets deployed outside your project |

Because bytecode cannot be overwritten:
- Editing a plain contract and redeploying on Labcoat Network creates a **new
  contract ID with empty storage** (the old ID remains on chain).
- To change logic while keeping the same ID and storage, put your logic behind
  a standard [upgradeable proxy or beacon](/docs/tutorials/upgradeable-contract/).

### 2. Token balances live on Bitcoin UTXOs

Alkanes tokens do not live in an account mapping by default — they are attached
to **Bitcoin transaction outputs (UTXOs)**. That single fact explains several
design rules you will see throughout Labcoat:

- **Outputs carrying Alkanes are protected from fees.** Labcoat never spends an
  Alkane-carrying UTXO to pay Bitcoin miner fees.
- **Single-asset UTXOs matter.** Atomic exchanges spend only outputs holding a
  single asset and return surplus to its own change output so the remaining
  balance stays tradeable.
- **Output ordering is deterministic.** In `labcoat call`, output `v0` is the
  protostone recipient (`--to`), higher `vN` outputs satisfy `--pointer`,
  `--refund`, or `--edict`, `--pay <address>:<sats>` payments follow in flag
  order (starting at `v1` by default), then wallet change, then the
  `OP_RETURN`.
- **Two-transaction deploys.** Deploying Wasm takes a **commit** transaction
  (funding a taproot output) followed by a **reveal** transaction (carrying the
  compressed Wasm in its witness).

### 3. Calls are cellpacks, and ABIs give them names

Under the hood, every Alkanes call is a **cellpack**: a list of `u128` values
`[block, tx, opcode, ...args]`.

In Rust, you annotate an enum with `#[derive(MessageDispatch)]`, `#[opcode(N)]`,
and `#[returns(...)]`. Compiling the contract exports a `__meta` ABI JSON blob
(`build/<name>.abi.json`) that lets the CLI, `deploy.rs`, `labcoat-test`, and
the generated TypeScript client call methods by name (`get_count` / `getCount`)
with typed arguments instead of raw opcodes. Numeric opcodes stay available
whenever you need raw cellpack arguments.

## Which state file does what?

A Labcoat project can contain up to three deployment-related files. Each has a
distinct job:

| File | Purpose | Created by | Commit to Git? | After `labcoat reset` |
| --- | --- | --- | --- | --- |
| `labcoat.lock` | Active address book mapping contract names to `block:tx` IDs per network (`call`, `simulate`, `generate web`) | `labcoat deploy` | Yes, for shared networks | Redeploy to refresh `labcoat` entries |
| `deployments/<network>.json` | Per-network `deploy.rs` run file recording every executed step, arguments, and replacement history | `labcoat deploy` / `labcoat import` | Commit shared networks (`signet.json`); ignore `labcoat.json` | Ignored automatically when chain ID changes |
| `.labcoat/state/<env>/state.json` | Opt-in local durable state with append-only history, OS lease lock, and reset protection | `labcoat state migrate` | No (local development only) | Blocks deploy with `STATE_CHAIN_MISMATCH` until archived or switched |

If you are just getting started, you only need `deploy.rs`, `deployments/`, and
`labcoat.lock`. See [Deployment state](/docs/deployment-state/) when you want
explicit reset guards and local multi-instance history.

## Next steps

- [Your first contract](/docs/tutorials/first-contract/) walks through the
  starter Counter code, tests, deploy, call, and trace.
- [Contracts](/docs/contracts/) covers authoring patterns, shared workspace
  libraries, builds, calls, and traces.
- [Testing](/docs/testing/) covers native host tests (`labcoat test`) and
  isolated network end-to-end tests (`labcoat test --e2e`).
- [Protocol reference](/docs/reference/protocol/) has the compact low-level
  encoding rules.
