---
title: Testing
description: Run fast native contract tests with labcoat-test and full network end-to-end tests against an isolated Labcoat Network.
---

Labcoat includes two complementary test layers under `tests/`:

| Layer | Command | Speed | What it covers |
| --- | --- | --- | --- |
| Native host tests | `labcoat test` | Seconds (after first build) | Contract logic, storage, reverts, cross-contract calls, and template clones in memory |
| Network end-to-end tests | `labcoat test --e2e` | Tens of seconds | Full `deploy.rs` execution, real transactions, Alkane balances, fuel metering, and multi-wallet flows |

Run native tests during inner-loop contract development and end-to-end tests
before committing deployment changes or upgrades.

## Native host tests

```bash
labcoat test
labcoat test my-token
```

Native Rust integration tests run compiled WASIp1 contracts through
`labcoat-test`, keeping the feedback loop fast and outside the chain. Each
`ContractHarness` has isolated in-memory storage that persists across calls on
that harness. Generated projects obtain `labcoat-test` from this repository's
matching `cli-vX.Y.Z` Git tag, so the CLI and test API advance as one release.

### Chain context

A contract reads chain metadata from the harness's context. Set the block
height—and the block or transaction bytes if the contract inspects them—before
a call:

```rust
let mut contract = ContractHarness::for_contract("my-token")?;
contract.context_mut().height = 840_000;
```

### Cross-contract calls

To test a contract that calls another, mount the callee at the Alkane ID the
caller expects. `call`, `staticcall`, and `delegatecall` then reach it, and a
call that reverts leaves every contract's storage untouched:

```rust
contract.deploy((2, 7), "price-feed")?;
contract.set_storage_of((2, 7), b"/price", 42u128.to_le_bytes());
contract.call_method("buy", &[])?;
assert!(contract.storage_value_of((2, 7), b"/sales").is_some());
```

### Templates and clones

A contract mounted at `2:n` or `4:n` also acts as a template. A call to
`[5, n]` or `[6, n]` creates a clone at `2:<sequence>`, matching on-chain
behavior: the clone runs the template's code with its own storage, and the
sequence advances. Clones stay mounted on the harness for later calls; a
reverted call creates no clone and leaves the sequence unchanged:

```rust
factory.deploy((4, 1), "token")?;
factory.context_mut().sequence = 100;
factory.call_method("create_token", &[])?;
assert!(factory.storage_value_of((2, 100), b"/initialized").is_some());
assert_eq!(factory.context().sequence, 101);
```

The sequence starts at `1`, or just past the highest `2:n` ID already mounted
on the harness. Contracts read it through `sequence()`.

### Asserting reverts

A failing call returns `HarnessError::Revert` with the contract's error message
or trap reason. Assert on a message substring with `assert_revert_with`, or use
`assert_revert` when any revert suffices:

```rust
assert_revert_with(contract.call_method("initialize", &[]), "already initialized");
```

:::note[Harness boundaries]
`ContractHarness` does not track wallet Alkane balances (`balance()` reads
zero, though calls still hand outgoing transfers to callees and receive
returned transfers), and it does not meter fuel. Verify balance accounting and
fuel consumption with `labcoat test --e2e` or `labcoat trace`.
:::

### `labcoat-test` API summary

| Method or helper | Purpose |
| --- | --- |
| `ContractHarness::for_contract(name)` | Load a contract from the project's WASIp1 test build |
| `call_method(name, &[Value::U128(...), Value::String(...)])` | Invoke an ABI method by name and return `CallResult` (`data`, `data_text()`, `transfers`) |
| `call_opcode(opcode, &[u128])` | Invoke a numeric opcode with raw cellpack values |
| `context()` / `context_mut()` | Read or set block `height`, `sequence`, block/tx bytes, and incoming transfers |
| `storage_value(key)` / `storage_u128(key)` / `set_storage(key, val)` | Inspect or seed raw contract storage directly |
| `deploy((block, tx), pkg)` / `storage_value_of` / `set_storage_of` | Mount peer or template contracts for cross-contract calls and clones |
| `assert_revert(res)` / `assert_revert_with(res, "substring")` | Assert that a call reverted (and optionally matched a message) |

## End-to-end tests

```bash
labcoat test --e2e
labcoat test --e2e covered_call --no-reset
```

`labcoat test --e2e` starts the project's own e2e Labcoat Network on a fresh
chain, executes `deploy.rs`, runs the `#[ignore]`d tests in `tests/e2e.rs`, and
stops the network again. Pass a test-name filter to run a subset, and
`--no-reset` to keep the chain from the previous run. End-to-end runs refuse
any shared network.

### Isolation from your interactive chain

The e2e network is completely separate from the shared Labcoat Network that
`labcoat up` manages. It lives under the project's git-ignored `.labcoat/e2e/`
directory with its own chain, port, wallet, and deployment records
(`labcoat.lock`, `deployments/`, and durable state). Running `labcoat test --e2e`
never resets your working chain or overwrites your deployment files, and two
projects can run e2e tests concurrently.

The tests and any `labcoat` commands they invoke reach the isolated network
through `LABCOAT_DATA_HOME`, `LABCOAT_RPC_PORT`, `LABCOAT_RPC_URL`, and
`LABCOAT_RECORDS_DIR`, which `labcoat test --e2e` sets automatically.
`labcoat test --e2e --json` reports these paths under `result.network`.

Tests are compiled and any filter is validated before the network boots. A
filter that matches no test fails with `TEST_FAILED` instead of silently
passing.

### Writing `tests/e2e.rs`

```rust
use labcoat_test::e2e::{Call, E2e};

#[test]
#[ignore = "network e2e — run with `labcoat test --e2e`"]
fn counter_increments_across_wallets() {
    let e2e = E2e::from_env().unwrap();
    let counter = e2e.contract("counter").unwrap();
    assert_eq!(e2e.simulate_uint(&counter, "get_count", &[]).unwrap(), 0);

    // A disposable wallet funded from the faucet.
    let alice = e2e.wallet("alice", 1.0).unwrap();
    e2e.call(Call::new(&counter, "increment").wallet(&alice))
        .unwrap()
        .success()
        .unwrap();
    assert_eq!(e2e.simulate_uint(&counter, "get_count", &[]).unwrap(), 1);
}
```

Key `labcoat_test::e2e::E2e` helpers:

- `e2e.contract(name)` resolves any contract or external step from `deploy.rs`.
- `e2e.created(step, index)` returns an Alkane created by a deploy transaction
  (such as a beacon or proxy auth token at index `1`).
- `e2e.wallet(name, btc)` creates and funds disposable wallets for multi-party
  flows.
- `Call` and `Deploy` builders support inputs, recipients, pointers, edicts,
  and payments.
- `Call::abi(&implementation)` and `e2e.simulate_uint_via(&proxy, &logic, ...)`
  call methods through an upgradeable proxy using the implementation's ABI.
- `outcome.created()` lists the Alkanes a call created, such as a factory's
  clones, and `outcome.returned()` the `(block:tx, amount)` pairs it returned
  to its pointer output.
- `e2e.simulate_uint(...)` and `e2e.simulate_text(...)` decode a read that
  returns a number or text.

### Complete examples

- [covered-call](https://github.com/jonatns/labcoat/tree/main/docs/examples/covered-call):
  a four-step deployment with an external reference and a two-wallet protocol
  test.
- [upgradeable-counter](https://github.com/jonatns/labcoat/tree/main/docs/examples/upgradeable-counter):
  a contract behind a beacon proxy tested through `tests/e2e.rs`.
- [orbitals](https://github.com/jonatns/labcoat/tree/main/docs/examples/orbitals):
  a collection that clones an orbital template for every mint, from the
  [orbitals tutorial](/docs/tutorials/orbitals/).
