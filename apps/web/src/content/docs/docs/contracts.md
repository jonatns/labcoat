---
title: Contracts and testing
description: Author Alkanes contracts, share libraries, run native and e2e tests, build, deploy, simulate, call, and trace.
---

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

## Test before compiling

```bash
labcoat test
labcoat test my-token
```

Native Rust integration tests run contracts through `labcoat-test`, keeping the
fast feedback loop outside the chain. Each `ContractHarness` has isolated
in-memory storage that persists across calls on that harness. Use
`storage_value` to inspect raw state or `set_storage` to seed a test fixture.
Generated projects obtain the harness from this repository's matching
`cli-vX.Y.Z` Git tag, so the CLI and test API advance as one release.

A contract reads the chain from the harness's context. Set the block height,
and the block or transaction if the contract reads them, before a call:

```rust
let mut contract = ContractHarness::for_contract("my-token")?;
contract.context_mut().height = 840_000;
```

To test a contract that calls another, deploy the other one at the Alkane id
the caller expects. `call`, `staticcall`, and `delegatecall` then reach it,
and a call that fails leaves every contract's storage as it was:

```rust
contract.deploy((2, 7), "price-feed")?;
contract.set_storage_of((2, 7), b"/price", 42u128.to_le_bytes());
contract.call_method("buy", &[])?;
assert!(contract.storage_value_of((2, 7), b"/sales").is_some());
```

A contract deployed at `2:n` or `4:n` is also a template. A call to `[5, n]`
or `[6, n]` creates a clone of it at `2:<sequence>`, as on chain: the clone
runs the template's code as itself, with storage of its own, and the sequence
advances. Clones stay on the harness, so later calls reach them by id, and a
call that fails keeps no clone and leaves the sequence where it was:

```rust
factory.deploy((4, 1), "token")?;
factory.context_mut().sequence = 100;
factory.call_method("create_token", &[])?;
assert!(factory.storage_value_of((2, 100), b"/initialized").is_some());
assert_eq!(factory.context().sequence, 101);
```

The sequence starts at 1, or just past the highest `2:n` id the harness
already uses, and a contract reads it through `sequence()`.

A call that fails returns `HarnessError::Revert` with the reason: the message
of the error the contract returned, or the trap that stopped it. Assert on it
with `assert_revert_with`, or use `assert_revert` when any failure will do:

```rust
assert_revert_with(contract.call_method("initialize", &[]), "already initialized");
```

The harness does not track Alkane balances: a call hands its outgoing
transfers to the callee and receives the callee's in return, and `balance()`
reads zero. It does not meter fuel either. Test both on Labcoat Network,
where `labcoat trace` reports the fuel each call used, or run
`labcoat test --e2e` (see [End-to-end tests](/docs/deployments/#end-to-end-tests)).

### `labcoat-test` API summary

| Method / helper | Purpose |
| --- | --- |
| `ContractHarness::for_contract(name)` | Load a contract from the project's WASIp1 test build |
| `call_method(name, &[Value::U128(...), Value::String(...)])` | Invoke an ABI method by name and return `CallResult` (`data`, `data_text()`, `transfers`) |
| `call_opcode(opcode, &[u128])` | Invoke a numeric opcode with raw cellpack values |
| `context()` / `context_mut()` | Read or set block `height`, `sequence`, block/tx bytes, and incoming transfers |
| `storage_value(key)` / `storage_u128(key)` / `set_storage(key, val)` | Inspect or seed raw contract storage directly |
| `deploy((block, tx), pkg)` / `storage_value_of` / `set_storage_of` | Mount peer or template contracts for cross-contract calls and clones |
| `assert_revert(res)` / `assert_revert_with(res, "substring")` | Assert that a call reverted (and optionally matched a message) |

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

On Labcoat Network, an edited contract redeploys with a new id and empty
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
undeployed local build in the isolated host test runtime. Calls create a
transaction and wait for indexing and decoded execution status.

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

Use ordinary shell scripts to compose multiple commands. Labcoat does not
currently include a contract script runner.

## Trace

```bash
labcoat trace <txid> --wait
```

Trace output includes decoded create, invoke, return, and revert events across
every protostone in the transaction.
