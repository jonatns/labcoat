---
title: Contracts
description: Author Alkanes contracts, share workspace libraries, build WebAssembly artifacts, deploy, simulate, call, and trace.
---

Explore [Poll](https://play.labcoat.sh/?example=poll&mode=browser) to see how a
contract stores votes, or [Calculator](https://play.labcoat.sh/?example=calculator&mode=browser)
to try a method with two arguments. The [Playground guide](/docs/playground/)
shows how to export either example as a Cargo workspace.

## Authoring contracts

Each contract lives in its own Cargo package under `contracts/<name>/`. Add a
minimal contract package and matching host test from anywhere in the project:

```bash
labcoat new my-token
```

Every Alkanes contract has four parts:

1. **Responder struct and dispatch macro:** implement `AlkaneResponder` on a
   unit struct and wire it up with `declare_alkane!`.
2. **Typed message enum (`#[derive(MessageDispatch)]`):** each variant has an
   `#[opcode(N)]` and an optional `#[returns(...)]` attribute. Compiling the
   contract exports this metadata as `__meta` (`build/<name>.abi.json`) so the
   CLI, `deploy.rs`, `labcoat-test`, and generated web clients call methods by
   name.
3. **Key-value storage (`StoragePointer`):** contract state lives under byte
   keys such as `StoragePointer::from_keyword("/count")`. Returning an `Err`
   from any handler reverts the call and discards all writes.
4. **Initialization and Alkane forwarding:** call `self.observe_initialization()?`
   in your opcode `0` initializer so it executes at most once, and build
   responses with `CallResponse::forward(&context.incoming_alkanes)` unless a
   method intentionally consumes or burns incoming Alkanes.

### Supported ABI types

Named method calls encode and decode these types automatically:

| Rust ABI type | CLI argument | Web client argument / return |
| --- | --- | --- |
| `u128` | Decimal or `0x` hex | `bigint \| number` → `bigint` |
| `String` | Single UTF-8 shell argument | `string` → `string` |
| `AlkaneId` | `block:tx` | `"block:tx" \| { block, tx }` → `{ block, tx }` |
| `Vec<u8>` | Return only (raw bytes) | Return only (`Uint8Array`) |

For `Vec<T>`, custom structs, or multi-cell binary layouts, pass a decimal
opcode instead of a method name to send raw cellpack `u128` arguments.

### Shared contract libraries

When multiple contracts share types, storage keys, or math helpers, place a
regular Rust library crate under `crates/<name>/`, add it to the root
`Cargo.toml` workspace `members`, and depend on it by path from each contract's
`Cargo.toml`:

```toml
# Root Cargo.toml
[workspace]
members = ["contracts/*", "crates/shared-math"]
```

`labcoat build` and `labcoat test` build only contract packages under
`contracts/*/`, while Cargo compiles any shared library crate they depend on
automatically.

## Test

Run fast in-memory host tests before compiling deployment artifacts, and run
end-to-end tests against an isolated Labcoat Network to verify `deploy.rs`,
balances, and fuel:

```bash
labcoat test
labcoat test my-token
labcoat test --e2e
```

See [Testing](/docs/testing/) for the full `ContractHarness` API,
cross-contract test setup, template cloning, revert assertions, and writing
`tests/e2e.rs`.

## Build

```bash
labcoat build my-token
```

Compilation writes:

- `build/my-token.wasm`: raw deployable module.
- `build/my-token.wasm.gz`: compressed distribution artifact.
- `build/my-token.abi.json`: opcode, input, and output metadata.

## Deploy

```bash
labcoat plan
labcoat deploy

# One step of deploy.rs
labcoat deploy my-token

# Advanced: a prebuilt raw artifact that deploy.rs does not declare
labcoat deploy --wasm /path/to/my-token.wasm --name my-token
```

A project deploys what its `deploy.rs` declares, and a new project's declares
its Counter contract. Add one with `d.contract("my-token", "my-token")`.
Deploy recompiles every package the script references, uses a Bitcoin
commit/reveal envelope, waits for the create trace, and records each
`block:tx` ID in `labcoat.lock`. A step runs once per network, so deploying
again does nothing until a step is pending.

On Labcoat Network, an edited contract redeploys with a new ID and empty
storage. Other networks refuse until you pass `--replace`, and public networks
ask before every signature. See
[Deployment scripts](/docs/deployments/) for references between contracts,
existing Alkanes, and upgrades.

## Simulate and call

```bash
labcoat simulate counter get_count
labcoat call counter increment
labcoat call my-token mint 500
labcoat call registry set_name "Alice Smith"
labcoat call registry set_owner 2:3
```

Named selectors are resolved for the deployed contract. When the generated
local ABI belongs to the exact Wasm recorded in `labcoat.lock`, Labcoat uses it
without an indexer metadata request. If the local build differs, Labcoat warns
and transparently uses deployed metadata. Pass one shell argument per ABI
parameter: decimal or `0x` hexadecimal for `u128`, one UTF-8 argument for
`String`, and decimal `block:tx` for `AlkaneId`. Strings are encoded across as
many little-endian cells as needed. Use a numeric opcode to pass raw cellpack
arguments for `Vec<T>`, custom types, or other advanced calls.

Simulation never broadcasts, but it always executes the deployed contract
against live indexed chain state. Use `labcoat test <package>` to execute an
undeployed local build in the isolated host test runtime. A method whose ABI
returns an `AlkaneId` shows its result as `block:tx`.

Calls create a transaction and wait for indexing and decoded execution status.
The result names what a successful call left behind: `Created` lists the
Alkanes it created, such as the clones a factory makes, and `Returned` the
Alkanes its outermost call handed back, which land on the pointer output (the
wallet, or `--to`). With `--json` they are `result.created` and
`result.returned`, each present only when the call has some.

```text
Created      2:3
Returned     1 × 2:3
```

### Paying bitcoin in a call

A contract can require a bitcoin payment in the transaction that calls it: a
mint that checks the transaction's outputs for a payment to a payee before
it mints, for example. `--pay <address>:<sats>` adds that output, funded from
the wallet like the rest of the transaction. Repeat it to pay more than one
address.

```sh
labcoat call my-token mint 500 --pay bcrt1q...:10000
```

The outputs of a call transaction are, in order:

1. `v0`, the protostone recipient: `--to`, or the wallet's primary address.
2. Any higher `vN` that `--pointer`, `--refund`, or an `--edict` names, paying
   the wallet.
3. The payment outputs, in the order the flags were given.
4. The wallet's change, when there is any.
5. The `OP_RETURN` carrying the protostone.

So the first payment is `v1` unless a pointer, refund, or edict names a higher
output, and adding `--pay` never renumbers the outputs those flags address.
`--dry-run` and the JSON result list each payment with its output under
`payments`. An address of another network, or an amount under 546 sats, is
rejected with `CONFIG_INVALID` before anything is signed. `labcoat deploy`
does not take payments.

Token contracts should follow the Alkanes metadata convention: opcode `99`
returns the name and `100` the symbol, both as UTF-8 text, or leave both
unimplemented. Balance views ask every held token for these values, and a
contract that answers with other bytes makes `labcoat balance`, exchanges, and
`call --inputs` fail for every address holding it.

The indexer reads them with 100,000 fuel each. A name that takes more, for
example one that asks another contract, reads as unknown, and wallets show the
token without one. Keep both methods to a storage read: a contract that
derives its name from elsewhere can copy it into storage when it initializes,
as the [orbitals tutorial](/docs/tutorials/orbitals/) does. `labcoat balance`
lists each Alkane's name and symbol and warns about any it could not read.

Use ordinary shell scripts to compose multiple commands. Labcoat does not
currently include a contract script runner.

## Trace

```bash
labcoat trace <txid> --wait
```

Trace output includes decoded create, invoke, return, and revert events across
every protostone in the transaction.
