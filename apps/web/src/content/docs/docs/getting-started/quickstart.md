---
title: Quick start
description: Scaffold, test, fund, build, deploy, call, and trace an Alkanes contract.
---

[Try Labcoat in your browser](https://play.labcoat.sh/?example=counter&mode=browser) to run Counter immediately.
For the browser version of this walkthrough, see the [Playground guide](/docs/playground/).

Prefer to hand this to a coding agent? Give it the prompt in
[Start with an agent](/docs/getting-started/agent-onboarding/).

## Before you start

Install the CLI and the
[compilation prerequisites](/docs/getting-started/installation/#compilation-prerequisites):
rustup, LLVM Clang with a WebAssembly backend, and `protoc`. Check them with:

```bash
labcoat doctor
```

:::note[Before your first `labcoat up`]
`labcoat doctor` warns on `runtime bundle` and `wallet` until `labcoat up`
downloads the indexer module and creates the built-in wallet. Your toolchain
checks (`cargo`, `rustup`, `wasm C compiler`, and `protoc`) should all pass.
:::

## Create and test a contract

```bash
labcoat init hello-alkane
cd hello-alkane
labcoat test
```

:::tip[First build time]
The first `labcoat test` installs the project's pinned Rust toolchain and
compiles `alkanes-rs` and `metashrew` from source, which can take 5–20 minutes
depending on your machine. Subsequent test runs take seconds because Cargo
caches those artifacts.
:::

Run `labcoat init` without a name to enter it interactively. Initialization
always creates a new folder and refuses an existing destination. Every project
starts with a fixed Counter contract, native integration tests, public
configuration, deployment state, and agent instructions. Add more contract
packages later with `labcoat new <name>`.

## Start the local chain

```bash
labcoat up
labcoat status
```

The network comes with a funded wallet, so you can deploy right away. See
[Wallets](/docs/projects-configuration/#wallets) for other networks.

## Plan and deploy

```bash
labcoat plan
labcoat deploy
```

The project's `deploy.rs` declares one step: its Counter contract.
`labcoat plan` shows that step as pending and signs nothing.
`labcoat deploy` recompiles the Cargo package, creates the
commit/reveal envelope, and records the resulting Alkanes ID in
`labcoat.lock`. The step runs once, so deploying again does nothing.

## Interact and inspect

```bash
labcoat simulate counter get_count        # Result  0
labcoat call counter increment            # prints the Transaction ID
labcoat trace <transaction-id> --wait
labcoat simulate counter get_count        # Result  1
```

`call` prints the transaction it sent on its `Transaction` line; pass that ID
to `trace`. In a script, read it from the JSON envelope instead:

```bash
txid=$(labcoat call counter increment --json | jq -r .result.txid)
labcoat trace "$txid" --wait
```

The trace lists what the transaction did inside the contract: a `call` into
the Counter and its `return`. The count read by `simulate` goes from `0` to
`1`.

Method names resolve against the deployed contract. A matching generated ABI
avoids an indexer metadata request; if the local build differs, Labcoat warns
and uses deployed metadata. Numeric opcodes remain available when you need to
provide raw cellpack arguments. Simulation always uses deployed code and live
indexed state; use `labcoat test counter` for an undeployed local build.

Finish by stopping the shared Labcoat Network:

```bash
labcoat down
```

## Next steps

- [Your first contract](/docs/tutorials/first-contract/) explains the
  Counter, then adds a method and deploys the change.
- [A web app](/docs/tutorials/web-app/) puts a browser page in front of the
  Counter, with reads and wallet-signed writes.
- [Tokens and exchanges](/docs/tutorials/token-exchange/) builds on this
  project: a fixed-supply token, two wallets, and an atomic swap.
- [Deployment scripts](/docs/deployments/) covers `deploy.rs` in full:
  contracts that reference each other, existing Alkanes, and upgrades.
- [An upgradeable contract](/docs/tutorials/upgradeable-contract/) puts this
  project's Counter behind a proxy and upgrades it.
