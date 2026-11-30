---
title: Labcoat documentation
description: Build, test, deploy, simulate, and trace Alkanes smart contracts with one CLI and Labcoat Network.
slug: docs
---

Labcoat is the Rust-native CLI for building, testing, and operating Alkanes
smart contracts on Labcoat Network, a managed local Bitcoin regtest. It
connects project scaffolding, native tests, WebAssembly builds, wallets,
deployment, calls, simulation, and decoded traces.

> Early-stage software for local Alkanes development. Interfaces may change
> before 1.0; mainnet deployment controls are not production-ready.

```bash
curl -fsSL https://labcoat.sh/install | sh
labcoat init hello-alkane
cd hello-alkane
labcoat test
```

## Choose a path

<ul class="docs-paths not-content">
  <li>
    <a href="/docs/getting-started/quickstart/">
      <span class="path-label">Start</span>
      <strong>Quick start</strong>
      Go from an empty directory to a deployed, traced contract.
      <code>labcoat init</code>
    </a>
  </li>
  <li>
    <a href="/docs/contracts/">
      <span class="path-label">Contracts</span>
      <strong>Write and test contracts</strong>
      Native Rust tests, Wasm builds, deploys, calls, and traces.
      <code>labcoat test</code>
    </a>
  </li>
  <li>
    <a href="/docs/deployments/">
      <span class="path-label">Deploy</span>
      <strong>Deployment scripts</strong>
      Declare several contracts and their upgrades in one script; each step runs once.
      <code>labcoat deploy</code>
    </a>
  </li>
  <li>
    <a href="/docs/tutorials/first-contract/">
      <span class="path-label">Tutorial</span>
      <strong>Your first contract</strong>
      Read the starter Counter, deploy and call it, then add a method.
      <code>labcoat deploy</code>
    </a>
  </li>
  <li>
    <a href="/docs/tutorials/web-app/">
      <span class="path-label">Web</span>
      <strong>Build a web app</strong>
      Show a contract's state in a page and change it with a signed transaction.
      <code>labcoat generate web</code>
    </a>
  </li>
  <li>
    <a href="/docs/automation/">
      <span class="path-label">Agents</span>
      <strong>Automate with JSON and MCP</strong>
      Give scripts and coding agents the same typed operations.
      <code>labcoat mcp serve</code>
    </a>
  </li>
</ul>

## Key concepts

**Labcoat Network.** Labcoat's local, private, resettable Alkanes network. It
runs Bitcoin regtest under the hood with the Alkanes and Esplora indexes built
in, and it is not Signet. `labcoat up` starts it and `labcoat reset` wipes it.
See [Labcoat Network and wallets](/docs/labcoat-network/).

**A project.** `labcoat init` creates a Cargo workspace with a Counter
contract, native tests, `labcoat.toml` for settings, and a `rust-toolchain.toml`
that pins the Rust release Labcoat is tested with. See
[Projects and configuration](/docs/projects-configuration/).

**`labcoat.lock`.** The per-network record of what you deployed and where:
each contract name maps to its `block:tx` ID, so later commands can use the
name. Commit it when deployments are shared project state.

**`deploy.rs`.** A deployment script declaring every contract, reference,
and upgrade in a deployment, which `labcoat plan` reviews and `labcoat deploy`
runs once per network.
See [Deployment scripts](/docs/deployments/).

**One release unit.** Each `cli-vX.Y.Z` release ships the CLI, its exact
Labcoat Network runtime, and the matching `labcoat-test` harness together.
After upgrading the CLI, run `labcoat upgrade` in each project. See
[Stability and releases](/docs/reference/stability/), and the
[changelog](https://github.com/jonatns/labcoat/blob/main/CHANGELOG.md) for
what changed in each release.

## The supported interface

The `labcoat` executable is the public interface. Internal Rust crates may evolve,
but CLI commands, `labcoat/v1/*` JSON envelopes, and MCP tools are designed for
automation.

Every JSON error includes a stable code, a human-readable message, and a
recovery hint naming the next useful command. See
[Errors and recovery](/docs/reference/errors/).
